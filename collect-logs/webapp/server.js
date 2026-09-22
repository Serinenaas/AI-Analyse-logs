const express = require('express');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Hardcoded mock credentials — for local lab/testing purposes only.
const USERS = {
  admin: 'secret123',
  user: 'password123',
};

const LOGIN_PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Login</title>
  <style>
    body { font-family: system-ui, sans-serif; background:#0f172a; color:#e2e8f0;
           display:flex; align-items:center; justify-content:center; height:100vh; margin:0; }
    form { background:#1e293b; padding:2rem 2.5rem; border-radius:10px; width:280px; }
    h1 { font-size:1.25rem; margin:0 0 1.25rem; }
    label { display:block; font-size:.85rem; margin-bottom:.25rem; color:#94a3b8; }
    input { width:100%; padding:.5rem .6rem; margin-bottom:1rem; border-radius:6px;
            border:1px solid #334155; background:#0f172a; color:#e2e8f0; box-sizing:border-box; }
    button { width:100%; padding:.6rem; border:none; border-radius:6px; background:#3b82f6;
             color:#fff; font-weight:600; cursor:pointer; }
    button:hover { background:#2563eb; }
    #result { margin-top:1rem; font-size:.85rem; min-height:1.2em; }
  </style>
</head>
<body>
  <form id="loginForm">
    <h1>Sign in</h1>
    <label for="username">Username</label>
    <input id="username" name="username" autocomplete="username" />
    <label for="password">Password</label>
    <input id="password" name="password" type="password" autocomplete="current-password" />
    <button type="submit">Log in</button>
    <div id="result"></div>
  </form>
  <script>
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('username').value;
      const password = document.getElementById('password').value;
      const resultEl = document.getElementById('result');
      resultEl.textContent = 'Checking...';
      try {
        const res = await fetch('/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json().catch(() => ({}));
        resultEl.style.color = res.ok ? '#4ade80' : '#f87171';
        resultEl.textContent = res.ok
          ? (data.message || 'Login successful')
          : (data.message || 'Invalid credentials');
      } catch (err) {
        resultEl.style.color = '#f87171';
        resultEl.textContent = 'Request failed';
      }
    });
  </script>
</body>
</html>`;

app.get('/login', (req, res) => {
  res.set('Content-Type', 'text/html');
  res.send(LOGIN_PAGE);
});

app.post('/login', (req, res) => {
  const { username, password } = req.body || {};

  if (username && Object.prototype.hasOwnProperty.call(USERS, username) && USERS[username] === password) {
    return res.status(200).json({ status: 'ok', message: 'Login successful' });
  }

  return res.status(401).json({ status: 'error', message: 'Invalid credentials' });
});

app.get('/health', (req, res) => res.status(200).send('ok'));

app.get('/', (req, res) => res.redirect('/login'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`webapp listening on port ${PORT}`));
