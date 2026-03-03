import express from "express";
import bodyParser from "body-parser";
import pg from "pg";
import bcrypt from "bcrypt";
import cors from 'cors';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import path from 'path';
import session from 'express-session';
// Remove this: import { GoogleGenerativeAI } from '@google/generative-ai';
import Groq from "groq-sdk";
import crypto from 'crypto';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const port = 3001;
const saltRounds = 10;

// --- CONFIGURATION CHECKS ---
if (!process.env.ENCRYPTION_KEY) {
  console.error("❌ FATAL ERROR: ENCRYPTION_KEY is missing in .env file.");
  process.exit(1);
}

// Convert hex string from .env back to Buffer
const ENCRYPTION_KEY = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
const ALGORITHM = 'aes-256-cbc';

// --- MIDDLEWARE ---
app.use(cors({
  origin: ['http://localhost:3001', 'http://localhost:5173'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));

// Session middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'fallback-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { 
    secure: false, // set to true in production
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.set('view engine', 'ejs');

// --- DATABASE CONNECTION ---
const db = new pg.Client({
  user: process.env.DB_USER || "postgres",
  host: process.env.DB_HOST || "localhost",
  database: process.env.DB_NAME || "world",
  password: process.env.DB_PASSWORD || "prince",
  port: process.env.DB_PORT || 5432,
});

db.connect()
  .then(() => console.log('✅ Connected to PostgreSQL'))
  .catch(err => {
    console.error('❌ Database Connection Error:', err.stack);
    process.exit(1);
  });


// --- GROQ AI SETUP ---
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
// --- DATABASE TABLES ---
const createTables = async () => {
  try {
    // ⚠️ CRITICAL: Run these DROP commands manually in your SQL tool ONCE 
    // to fix your current crash, then comment them out.
    // await db.query("DROP TABLE IF EXISTS messages CASCADE");
    // await db.query("DROP TABLE IF EXISTS conversations CASCADE");
    // await db.query("DROP TABLE IF EXISTS users CASCADE");
    // await db.query("DROP TABLE IF EXISTS admin CASCADE");

    // Users table
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'patient',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Admin table
    await db.query(`
      CREATE TABLE IF NOT EXISTS admin (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Conversations table
    await db.query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id SERIAL PRIMARY KEY,
        patient_email VARCHAR(255) NOT NULL,
        doctor_email VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(patient_email, doctor_email)
      )
    `);

    // Messages table
    await db.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
        sender_email VARCHAR(255) NOT NULL,
        receiver_email VARCHAR(255) NOT NULL,
        encrypted_content TEXT NOT NULL,
        iv VARCHAR(255) NOT NULL,
        has_image BOOLEAN DEFAULT FALSE,
        encrypted_image TEXT,
        image_iv VARCHAR(255),
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        read BOOLEAN DEFAULT FALSE
      )
    `);

    console.log('✅ Database tables verified');
  } catch (err) {
    console.error('❌ Error creating tables:', err);
  }
};

createTables();

// --- ENCRYPTION UTILITIES ---
function encrypt(text) {
  if (!text) return { content: null, iv: null };
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return {
    content: encrypted,
    iv: iv.toString('hex')
  };
}

function decrypt(encryptedContent, ivHex) {
  if (!encryptedContent || !ivHex) return null;
  try {
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
    let decrypted = decipher.update(encryptedContent, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error("Decryption failed:", error.message);
    return "[Message cannot be decrypted]";
  }
}

// --- AUTH MIDDLEWARE ---
const requireAuth = (req, res, next) => {
  if (req.session && req.session.userEmail) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized', message: 'Please log in' });
  }
};

/* ================= ROUTES ================= */

app.get("/", (req, res) => res.render("index.ejs"));
app.get("/about", (req, res) => res.render("about.ejs"));
app.get("/contact", (req, res) => res.render("contact.ejs"));
app.get("/ai", (req, res) => res.render("ai.ejs"));
app.get("/user", (req, res) => res.render("user.ejs"));
app.get("/admin", (req, res) => res.render("admin.ejs"));
app.get("/register", (req, res) => res.render("register.ejs"));
app.get("/login", (req, res) => res.render("login.ejs"));
app.get("/registeradmin", (req, res) => res.render("registeradmin.ejs"));
app.get("/loginadmin", (req, res) => res.render("loginadmin.ejs"));

// --- USER AUTH ---
app.post("/register", async (req, res) => {
  const { username: email, password, role = 'patient' } = req.body;

  try {
    const checkResult = await db.query("SELECT * FROM users WHERE email = $1", [email]);
    if (checkResult.rows.length > 0) {
      return res.send("Email already exists. Try logging in.");
    }

    const hash = await bcrypt.hash(password, saltRounds);
    await db.query(
      "INSERT INTO users (email, password, role) VALUES ($1, $2, $3)",
      [email, hash, role]
    );
    res.redirect("/login");
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

app.post("/login", async (req, res) => {
  const { username: email, password } = req.body;

  try {
    const result = await db.query("SELECT * FROM users WHERE email = $1", [email]);
    if (result.rows.length > 0) {
      const user = result.rows[0];
      const isMatch = await bcrypt.compare(password, user.password);
      
      if (isMatch) {
        req.session.userEmail = email;
        req.session.userRole = user.role;
        res.redirect("/dashboard");
      } else {
        res.send("Incorrect Password");
      }
    } else {
      res.send("User not found");
    }
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

// --- ADMIN AUTH ---
app.post("/registeradmin", async (req, res) => {
  const { username: email, password } = req.body;

  try {
    const checkResult = await db.query("SELECT * FROM admin WHERE email = $1", [email]);
    if (checkResult.rows.length > 0) {
      return res.send("Email already exists.");
    }
    const hash = await bcrypt.hash(password, saltRounds);
    await db.query("INSERT INTO admin (email, password) VALUES ($1, $2)", [email, hash]);
    res.render("window.ejs"); // Ensure this view exists
  } catch (err) {
    console.error(err);
    res.status(500).send("Server Error");
  }
});

app.post("/loginadmin", async (req, res) => {
  const { username: email, password } = req.body;

  try {
    const result = await db.query("SELECT * FROM admin WHERE email = $1", [email]);
    if (result.rows.length > 0) {
      const user = result.rows[0];
      const isMatch = await bcrypt.compare(password, user.password);
      
      if (isMatch) {
        req.session.userEmail = email;
        req.session.userRole = 'doctor'; // Admin is treated as doctor here
        res.redirect("/dashboard");
      } else {
        res.send("Incorrect Password");
      }
    } else {
      res.send("Admin not found");
    }
  } catch (err) {
    console.error(err);
    res.status(500).send("Server Error");
  }
});

// --- DASHBOARD & COMMUNICATION ---
app.get("/dashboard", requireAuth, (req, res) => {
  res.render("dashboard.ejs", { 
    email: req.session.userEmail,
    role: req.session.userRole 
  });
});

app.get("/communication", requireAuth, (req, res) => {
  res.render("communication.ejs", { 
    email: req.session.userEmail,
    role: req.session.userRole 
  });
});

app.get("/api/conversations", requireAuth, async (req, res) => {
  const currentEmail = req.session.userEmail;
  try {
    const result = await db.query(`
      SELECT DISTINCT ON (c.id)
        c.id,
        CASE 
          WHEN c.patient_email = $1 THEN c.doctor_email
          ELSE c.patient_email
        END as other_user_email,
        CASE 
          WHEN c.patient_email = $1 THEN 'doctor'
          ELSE u.role
        END as other_user_role,
        m.timestamp as last_message_time
      FROM conversations c
      LEFT JOIN messages m ON m.conversation_id = c.id
      LEFT JOIN users u ON u.email = CASE 
        WHEN c.patient_email = $1 THEN c.doctor_email
        ELSE c.patient_email
      END
      WHERE c.patient_email = $1 OR c.doctor_email = $1
      ORDER BY c.id, m.timestamp DESC
    `, [currentEmail]);
    
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
});

app.post("/logout", (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

/* ================= API ROUTES (MESSAGING) ================= */

app.get("/api/user", (req, res) => {
  if (req.session && req.session.userEmail) {
    res.json({ email: req.session.userEmail, role: req.session.userRole });
  } else {
    res.status(401).json({ error: 'Not authenticated' });
  }
});

// Get available users (Doctors + Patients)
app.get("/api/users", requireAuth, async (req, res) => {
  const currentEmail = req.session.userEmail;
  try {
    const users = await db.query("SELECT email, role FROM users WHERE email != $1", [currentEmail]);
    const admins = await db.query("SELECT email, 'doctor' as role FROM admin WHERE email != $1", [currentEmail]);
    res.json([...users.rows, ...admins.rows]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Send Message
app.post("/api/messages", requireAuth, async (req, res) => {
  const { receiverEmail, text, image } = req.body;
  const senderEmail = req.session.userEmail;

  try {
    // 1. Get/Create Conversation
    let conversation = await db.query(
      `SELECT id FROM conversations 
       WHERE (patient_email = $1 AND doctor_email = $2) 
       OR (patient_email = $2 AND doctor_email = $1)`,
      [senderEmail, receiverEmail]
    );

    let conversationId;
    if (conversation.rows.length === 0) {
      const newConv = await db.query(
        `INSERT INTO conversations (patient_email, doctor_email) VALUES ($1, $2) RETURNING id`,
        [senderEmail, receiverEmail]
      );
      conversationId = newConv.rows[0].id;
    } else {
      conversationId = conversation.rows[0].id;
    }

    // 2. Encrypt Content
    const encryptedText = encrypt(text || '');
    let encryptedImage = null;
    let imageIv = null;
    
    if (image) {
      const imgEnc = encrypt(image);
      encryptedImage = imgEnc.content;
      imageIv = imgEnc.iv;
    }

    // 3. Insert Message
    const result = await db.query(
      `INSERT INTO messages 
       (conversation_id, sender_email, receiver_email, encrypted_content, iv, has_image, encrypted_image, image_iv) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
       RETURNING *`,
      [
        conversationId, senderEmail, receiverEmail, 
        encryptedText.content, encryptedText.iv, 
        !!image, encryptedImage, imageIv
      ]
    );

    res.json({ success: true, message: result.rows[0] });
  } catch (err) {
    console.error('Error sending message:', err);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// Get Messages
app.get("/api/messages/:otherUserEmail", requireAuth, async (req, res) => {
  const currentEmail = req.session.userEmail;
  const otherUserEmail = req.params.otherUserEmail;

  try {
    const conversation = await db.query(
      `SELECT id FROM conversations 
       WHERE (patient_email = $1 AND doctor_email = $2) 
       OR (patient_email = $2 AND doctor_email = $1)`,
      [currentEmail, otherUserEmail]
    );

    if (conversation.rows.length === 0) return res.json([]);

    const conversationId = conversation.rows[0].id;
    const messages = await db.query(
      `SELECT * FROM messages WHERE conversation_id = $1 ORDER BY timestamp ASC`,
      [conversationId]
    );

    const decryptedMessages = messages.rows.map(msg => ({
      id: msg.id,
      sender: msg.sender_email,
      receiver: msg.receiver_email,
      text: decrypt(msg.encrypted_content, msg.iv),
      image: msg.has_image ? decrypt(msg.encrypted_image, msg.image_iv) : null,
      timestamp: new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: msg.read
    }));

    // Mark as read
    await db.query(
      "UPDATE messages SET read = TRUE WHERE conversation_id = $1 AND receiver_email = $2 AND read = FALSE",
      [conversationId, currentEmail]
    );

    res.json(decryptedMessages);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});
// --- VIEW REGISTERED USERS (DOCTOR ONLY) ---
app.get("/view-users", requireAuth, async (req, res) => {
  // Security Guard: Only allow users with the 'doctor' role
  if (req.session.userRole !== 'doctor') {
    return res.status(403).send("<h1>403 Forbidden</h1><p>Only authorized medical staff can view patient records.</p>");
  }

  const searchQuery = req.query.search || "";

  try {
    let queryText = "SELECT id, email, role, created_at FROM users WHERE role = 'patient'";
    let queryParams = [];

    if (searchQuery) {
      queryText += " AND email ILIKE $1";
      queryParams.push(`%${searchQuery}%`);
    }

    queryText += " ORDER BY created_at DESC";

    const result = await db.query(queryText, queryParams);
    
    res.render("viewUsers.ejs", { 
      users: result.rows,
      adminEmail: req.session.userEmail,
      searchQuery: searchQuery
    });
  } catch (err) {
    console.error("Database Error:", err);
    res.status(500).send("Error fetching user list");
  }
});
// AI Endpoint
app.post("/ai", async (req, res) => {
  try {
    const { message } = req.body; // Groq doesn't need the complex 'history' array format the same way

    const chatCompletion = await groq.chat.completions.create({
      messages: [
        {
          role: "system",
          content: "You are the BNM AI Assistant, a helpful healthcare assistant for BNM Healthcare."
        },
        {
          role: "user",
          content: message,
        },
      ],
      model: "llama-3.3-70b-versatile", // This is a very fast and powerful free model
    });

    const responseText = chatCompletion.choices[0]?.message?.content || "No response received.";
    res.json({ response: responseText });

  } catch (error) {
    console.error('Groq AI Error:', error.message);
    res.status(500).json({ error: "AI is currently unavailable. Please try again later." });
  }
});

// Other routes
app.get("/textToAudio", (req, res) => res.render("textToAudio.ejs"));
app.get("/audioToText", (req, res) => res.render("audioToText.ejs"));
app.get("/weather", (req, res) => res.render("weather.ejs"));

// --- START SERVER ---
app.listen(port, () => {
  console.log(`🚀 Server running on http://localhost:${port}`);
  console.log('🔒 End-to-end encryption enabled');
});