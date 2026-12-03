require('dotenv').config();
const path = require('path');
const express = require('express');
const axios = require('axios');
const multer = require('multer');
const { Readable } = require('stream');

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(express.json());

const NC_USER = process.env.NC_USER;
const NC_PASS = process.env.NC_PASS;
const NC_WEBDAV_BASE = process.env.NC_WEBDAV_BASE;

const authHeader = () =>
  'Basic ' + 
Buffer.from(`${NC_USER}:${NC_PASS}`).toString('base64');

const configured = () => NC_USER && NC_PASS && NC_WEBDAV_BASE;


// upload pdf to nextcloud
app.post('/api/upload-governance-pdf', upload.single('file'), async (req, res) => {
  if (!configured) {
    return res.status(500).json({ error: 'Server missing Nextcloud configuration' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
  const safeName = path.basename(originalName);

  if (!safeName.toLowerCase().endsWith('.pdf')) {
    return res.status(400).json({ error: 'Only PDF files are allowed' });
  }

  const targetUrl = `${NC_WEBDAV_BASE}/PDF_Upload/${encodeURIComponent(safeName)}`;
  try {
    const response = await axios.put(targetUrl, req.file.buffer, {
      auth: { username: NC_USER, password: NC_PASS },
      headers: { 'Content-Type': 'application/pdf' },
      maxBodyLength: Infinity,
    });
    res.status(response.status).json({ message: 'Upload successful' });
  } catch (error) {
    console.error('WebDAV upload error:', 
      error.response?.status, 
      error.response?.data || error.message);
    res.status(500).json({ error: 'Upload failed' });
  }
});

// List PDFs in PDF_Upload folder (PROPFIND)
app.get('/api/pdfs', async (req, res) => {
  if (!configured) {
    return res.status(500).json({ error: 'Server missing Nextcloud configuration' });
  }

  const targetFolderUrl = `${NC_WEBDAV_BASE}/PDF_Upload/`;

  try {
    const ncRes = await fetch(targetFolderUrl, {
      method: 'PROPFIND',
      headers: {
        Authorization: authHeader(),
        Depth: '1',
      },
    });

    if (!ncRes.ok) {
      if (ncRes.status === 404) return res.json([]);
      throw new Error(`Nextcloud PROPFIND failed: ${ncRes.status} ${ncRes.statusText}`);
    }

    const xmlText = await ncRes.text();
    const regex = /<[^>]*href[^>]*>.*?\/PDF_Upload\/([^<]+)<\/[^>]*href>/gi;
    const files = [];
    let match;
    while ((match = regex.exec(xmlText)) !== null) {
      const decodedName = decodeURIComponent(match[1]).trim();
      if (decodedName && decodedName.toLowerCase().endsWith('.pdf')) {
        files.push({ 
          name: decodedName, 
          url: `/api/pdf-file/${encodeURIComponent(decodedName)}` });
      }
    }
    
    const uniqueFiles = Array.from(new Map(files.map((f) => [f.name, f])).values());
    res.json(uniqueFiles);
  } catch (err) {
    console.error('PROPFIND error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Stream specific PDF file
app.get('/api/pdf-file/:filename', async (req, res) => {
  if (!configured()) {
    return res.status(500).send('Server missing Nextcloud configuration');
  }

  try {
    const safeName = path.basename(req.params.filename);
    const targetUrl = `${NC_WEBDAV_BASE}/PDF_Upload/${encodeURIComponent(safeName)}`;
    const ncRes = await fetch(targetUrl, { headers: { Authorization: authHeader() } });

    if (!ncRes.ok) return res.status(ncRes.status).send('Not found');
    res.setHeader('Content-Type', 'application/pdf');

    if (ncRes.body) {
      Readable.fromWeb(ncRes.body).pipe(res);
    } else {
      res.send(Buffer.from(await ncRes.arrayBuffer()));
    }
  } catch (err) {
    console.error('Stream error:', err);
    res.status(500).send('Error streaming PDF');
  }
});

const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));
app.get('*', (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) res.status(404).send('Not found');
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Express server running on port ${PORT}`);
});