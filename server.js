const express = require('express');
const sqlite3 = require('sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || require('crypto').randomBytes(64).toString('hex');

app.use(express.json({ limit: '50mb' }));

const dbPath = process.env.DATABASE_PATH || path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening SQLite database:', err);
  } else {
    console.log('Connected to SQLite database at', dbPath);
    db.run('PRAGMA foreign_keys = ON');
    
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS user_states (
        user_id INTEGER PRIMARY KEY,
        data TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
  }
});

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.status(401).json({ error: 'Access token missing' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
}

app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const emailLower = email.toLowerCase().trim();
  
  try {
    const passwordHash = await bcrypt.hash(password, 10);

    db.run(
      'INSERT INTO users (email, password_hash) VALUES (?, ?)',
      [emailLower, passwordHash],
      function(err) {
        if (err) {
          if (err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'Email already registered' });
          }
          console.error(err);
          return res.status(500).json({ error: 'Failed to create user account' });
        }

        const userId = this.lastID;
        
        db.run(
          'INSERT INTO user_states (user_id, data) VALUES (?, ?)',
          [userId, '{}'],
          (err) => {
            if (err) {
              console.error(err);
              return res.status(500).json({ error: 'Failed to initialize user data store' });
            }

            const token = jwt.sign({ id: userId, email: emailLower }, JWT_SECRET, { expiresIn: '30d' });
            res.json({ token, email: emailLower });
          }
        );
      }
    );
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server authentication error' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const emailLower = email.toLowerCase().trim();

  db.get('SELECT * FROM users WHERE email = ?', [emailLower], async (err, user) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Database error' });
    }
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    try {
      const match = await bcrypt.compare(password, user.password_hash);
      if (!match) {
        return res.status(400).json({ error: 'Invalid email or password' });
      }

      const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '30d' });
      res.json({ token, email: user.email });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Server authentication error' });
    }
  });
});

app.get('/api/db', authenticateToken, (req, res) => {
  db.get('SELECT data FROM user_states WHERE user_id = ?', [req.user.id], (err, row) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Database read failed' });
    }
    if (!row) {
      return res.json({});
    }
    try {
      res.json(JSON.parse(row.data));
    } catch (e) {
      res.status(500).json({ error: 'JSON parsing failed' });
    }
  });
});

app.post('/api/db', authenticateToken, (req, res) => {
  const dataStr = JSON.stringify(req.body);
  db.run(
    'INSERT INTO user_states (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data',
    [req.user.id, dataStr],
    function(err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: 'Database write failed' });
      }
      res.json({ success: true });
    }
  );
});

app.use(express.static(__dirname));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Invoice Tracker server running at http://localhost:${PORT}`);
});
