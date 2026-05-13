const express = require("express");
const mysql = require("mysql2");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const bodyParser = require("body-parser");

const app = express();
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static("public"));
app.use(session({ secret: "secretKey", resave: false, saveUninitialized: true }));

// DB connection
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "",
  database: "schooldb"
});

// Middleware for auth
function isAuthenticated(req, res, next) {
  if (req.session.user) return next();
  res.redirect("/login");
}

// Public home view
app.get("/", (req, res) => {
  db.query(`SELECT s.name, s.class, s.year_of_admission,
                   IFNULL((SELECT SUM(amount) FROM fees WHERE type IN ('school','exam')), 0) AS fees_to_pay
            FROM students s
            ORDER BY s.year_of_admission DESC, s.name`, (err, results) => {
    if (err) throw err;
    let rows = results.map(r => `
        <tr>
          <td>${r.name}</td>
          <td>${r.class}</td>
          <td>${r.year_of_admission}</td>
          <td>${r.fees_to_pay}</td>
        </tr>
      `).join("");
    if (!rows) {
      rows = `<tr><td colspan="4">No students found.</td></tr>`;
    }
    res.send(`<!DOCTYPE html>
      <html>
      <head>
        <link rel="stylesheet" href="/style.css">
        <title>Students</title>
      </head>
      <body>
        <div class="top-bar">
          <a href="/login" class="login-button">Admin Login</a>
        </div>
        <h1>Students</h1>
        <div class="table-container">
          <table>
            <thead>
              <tr><th>Name</th><th>Class</th><th>Year of Admission</th><th>Fees to Pay</th></tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>
      </body>
      </html>`);
  });
});

// Login page
app.get("/login", (req, res) => {
  res.send(`<!DOCTYPE html>
  <html>
  <head>
    <link rel="stylesheet" href="/style.css">
    <title>Login</title>
  </head>
  <body>
    <h1>Admin Login</h1>
    <form method="post" action="/login">
      <input name="username" placeholder="Username"/>
      <input name="password" type="password" placeholder="Password"/>
      <button type="submit">Login</button>
    </form>
  </body>
  </html>`);
});

app.post("/login", (req, res) => {
  const { username, password } = req.body;
  db.query("SELECT * FROM users WHERE username=?", [username], async (err, results) => {
    if (results.length > 0 && await bcrypt.compare(password, results[0].password)) {
      req.session.user = results[0];
      res.redirect("/dashboard");
    } else {
      res.send("Invalid credentials");
    }
  });
});

// Logout
app.get("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/login"));
});

// Dashboard with updated links
app.get("/dashboard", isAuthenticated, (req, res) => {
  res.send(`<!DOCTYPE html>
  <html>
  <head>
    <link rel="stylesheet" href="/style.css">
    <title>Admin Dashboard</title>
  </head>
  <body>
    <h1>Admin Dashboard</h1>
    <a href="/students">Manage Students</a><br>
    <a href="/fees">Manage Fees</a><br>
    <a href="/report">View Outstanding Balances</a><br>
    <a href="/logout">Logout</a>`);
});

// Add student
app.get("/students", isAuthenticated, (req, res) => {
  res.send(`<!DOCTYPE html>
  <html>
  <head>
    <link rel="stylesheet" href="/style.css">
    <title>Add Student</title>
  </head>
  <body>
    <h1>Add Student</h1>
    <form method="post" action="/students">
      <input name="name" placeholder="Name"/>
      <input name="dob" type="date"/>
      <input name="gender" placeholder="Gender"/>
      <input name="contact" placeholder="Contact"/>
      <input name="address" placeholder="Address"/>
      <input name="guardian" placeholder="Guardian"/>
      <input name="admission_no" placeholder="Admission No"/>
      <input name="class" placeholder="Class"/>
      <input name="section" placeholder="Section"/>
      <input name="year_of_admission" placeholder="Year"/>
      <button type="submit">Add Student</button>
    </form>
    <br><a href="/dashboard">Back</a>
  </body>
  </html>`);
});

app.post("/students", isAuthenticated, (req, res) => {
  db.query("INSERT INTO students SET ?", req.body, (err) => {
    if (err) throw err;
    res.send(`<!DOCTYPE html>
      <html>
      <head>
        <link rel="stylesheet" href="/style.css">
        <title>Student Added</title>
      </head>
      <body>
        <p>Student added successfully!</p>
        <a href="/dashboard">Back</a>
      </body>
      </html>`);
  });
});

// Add fee
app.get("/fees", isAuthenticated, (req, res) => {
  res.send(`<!DOCTYPE html>
  <html>
  <head>
    <link rel="stylesheet" href="/style.css">
    <title>Add Fee</title>
  </head>
  <body>
    <h1>Add Fee</h1>
    <form method="post" action="/fees">
      <select name="type">
        <option value="school">School</option>
        <option value="exam">Exam</option>
      </select>
      <input name="amount" placeholder="Amount"/>
      <input name="due_date" type="date"/>
      <button type="submit">Add Fee</button>
    </form>
    <br><a href="/dashboard">Back</a>
  </body>
  </html>`);
});

app.post("/fees", isAuthenticated, (req, res) => {
  db.query("INSERT INTO fees SET ?", req.body, (err) => {
    if (err) throw err;
    res.send(`<!DOCTYPE html>
      <html>
      <head>
        <link rel="stylesheet" href="/style.css">
        <title>Fee Added</title>
      </head>
      <body>
        <p>Fee added successfully!</p>
        <a href="/dashboard">Back</a>
      </body>
      </html>`);
  });
});

// Outstanding balances report
app.get("/report", isAuthenticated, (req, res) => {
  const query = `
    SELECT s.id, s.name,
           IFNULL(SUM(f.amount),0) AS total_fees,
           IFNULL(SUM(p.amount),0) AS total_paid,
           (IFNULL(SUM(f.amount),0) - IFNULL(SUM(p.amount),0)) AS balance
    FROM students s
    LEFT JOIN payments p ON s.id = p.student_id
    LEFT JOIN fees f ON f.id = p.fee_id
    GROUP BY s.id, s.name
  `;
  db.query(query, (err, results) => {
    if (err) throw err;
    let rows = "";
    results.forEach(r => {
      rows += `<tr><td>${r.name}</td><td>${r.total_fees}</td><td>${r.total_paid}</td><td>${r.balance}</td></tr>`;
    });
    const html = `<!DOCTYPE html>
      <html>
      <head>
        <link rel="stylesheet" href="/style.css">
        <title>Outstanding Balances Report</title>
      </head>
      <body>
        <h1>Outstanding Balances Report</h1>
        <table border="1">
          <tr><th>Student</th><th>Total Fees</th><th>Total Paid</th><th>Balance</th></tr>
          ${rows}
        </table>
        <br><a href="/dashboard">Back</a>
      </body>
      </html>`;
    res.send(html);
  });
});

// Payment entry form
app.get("/payments", isAuthenticated, (req, res) => {
  res.send(`<!DOCTYPE html>
  <html>
  <head><link rel="stylesheet" href="/style.css"></head>
  <body>
    <h1>Record Payment</h1>
    <form method="post" action="/payments">
      <input name="student_id" placeholder="Student ID"/>
      <input name="fee_id" placeholder="Fee ID"/>
      <input name="amount" placeholder="Amount"/>
      <input name="method" placeholder="Method (cash, mobile money, bank)"/>
      <input name="receipt_no" placeholder="Receipt No"/>
      <input name="date" type="date"/>
      <button type="submit">Save Payment</button>
    </form>
  </body>
  </html>`);
});

app.post("/payments", isAuthenticated, (req, res) => {
  db.query("INSERT INTO payments SET ?", req.body, (err) => {
    if (err) throw err;
    res.send("Payment recorded successfully! <a href='/dashboard'>Back</a>");
  });
});


app.listen(3000, () => console.log("Server running on http://localhost:3000"));
