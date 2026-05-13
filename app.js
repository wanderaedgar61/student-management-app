const express = require("express");
const mysql = require("mysql2");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const bodyParser = require("body-parser");

const app = express();
app.use(bodyParser.urlencoded({ extended: true }));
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

// Login page
app.get("/login", (req, res) => {
  res.send(`<form method="post" action="/login">
    <input name="username" placeholder="Username"/>
    <input name="password" type="password" placeholder="Password"/>
    <button type="submit">Login</button>
  </form>`);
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
  res.send(`<h1>Admin Dashboard</h1>
    <a href="/students">Manage Students</a><br>
    <a href="/fees">Manage Fees</a><br>
    <a href="/report">View Outstanding Balances</a><br>
    <a href="/logout">Logout</a>`);
});

// Add student
app.get("/students", isAuthenticated, (req, res) => {
  res.send(`<form method="post" action="/students">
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
  </form>`);
});

app.post("/students", isAuthenticated, (req, res) => {
  db.query("INSERT INTO students SET ?", req.body, (err) => {
    if (err) throw err;
    res.send("Student added successfully! <a href='/dashboard'>Back</a>");
  });
});

// Add fee
app.get("/fees", isAuthenticated, (req, res) => {
  res.send(`<form method="post" action="/fees">
    <input name="type" placeholder="Fee Type"/>
    <input name="amount" placeholder="Amount"/>
    <input name="due_date" type="date"/>
    <button type="submit">Add Fee</button>
  </form>`);
});

app.post("/fees", isAuthenticated, (req, res) => {
  db.query("INSERT INTO fees SET ?", req.body, (err) => {
    if (err) throw err;
    res.send("Fee added successfully! <a href='/dashboard'>Back</a>");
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
    let html = "<h1>Outstanding Balances Report</h1><table border='1'><tr><th>Student</th><th>Total Fees</th><th>Total Paid</th><th>Balance</th></tr>";
    results.forEach(r => {
      html += `<tr><td>${r.name}</td><td>${r.total_fees}</td><td>${r.total_paid}</td><td>${r.balance}</td></tr>`;
    });
    html += "</table><br><a href='/dashboard'>Back</a>";
    res.send(html);
  });
});

app.listen(3000, () => console.log("Server running on http://localhost:3000"));
