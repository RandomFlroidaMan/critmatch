require('dotenv').config({ quiet: true });
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('node:path');

const { attachUser } = require('./middleware/requireAuth');

const authRoutes = require('./routes/auth');
const progressRoutes = require('./routes/progress');
const communityRoutes = require('./routes/community');
const staffRoutes = require('./routes/staff');
const founderRoutes = require('./routes/founders');
const mitoRoutes = require('./routes/mito');
const shopifyRoutes = require('./routes/shopify');
const miscRoutes = require('./routes/misc');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cookieParser());
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use(attachUser);

app.use('/api/auth', authRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/community', communityRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/founders', founderRoutes);
app.use('/api/mito', mitoRoutes);
app.use('/api/shopify', shopifyRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', miscRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our end.' });
});

// Bind to 0.0.0.0 (not just localhost) so this is reachable when hosted on platforms
// like Replit that proxy in from outside the container.
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Overtime Wellness Community running on port ${PORT}`);
});
