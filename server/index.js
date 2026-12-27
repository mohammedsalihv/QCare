const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const locationRoutes = require("./routes/locationRoutes");
const kpiRoutes = require("./routes/kpiRoutes");
const documentRoutes = require("./routes/documentRoutes");
const incidentRoutes = require("./routes/incidentRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const riskRoutes = require("./routes/riskRoutes");
const auditRoutes = require("./routes/auditRoutes");
const complianceRoutes = require("./routes/complianceRoutes");
const feedbackRoutes = require("./routes/feedbackRoutes");
const designationRoutes = require("./routes/designationRoutes");
const path = require("path");

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", // Adjust this in production
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
  },
});

// Middleware to attach io to req
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Middleware
app.use(cors());
// Source observations and signed calculated previews can exceed the default 100 KB.
app.use('/api/kpi/automatic/preview', express.json({ limit: '1mb' }));
app.use('/api/kpi/submit-data', express.json({ limit: '2mb' }));
app.use('/api/settings/module-visibility', express.json({ limit: '1mb' }));
app.use(express.json());
app.use(require('./middleware/moduleAudit'));
app.use('/api/audit-events', require('./routes/moduleAuditRoutes'));
// Document files are served only by permission-checked document routes.
app.use('/uploads/profiles', express.static(path.join(__dirname, 'uploads/profiles')));
app.use('/uploads', (req, res) => res.status(404).json({ message: 'Open documents through the document library.' }));

// Connect Database
const databaseReady = connectDB();

// Initialize Cron Jobs
const cron = require("node-cron");
const { syncLDAPUsers } = require("./utils/ldapSync");

// Run LDAP Sync daily at midnight
cron.schedule("0 0 * * *", () => {
  console.log("Running scheduled LDAP Sync...");
  syncLDAPUsers();
});

// Initialize License Reminders
require("./scheduledJobs/licenseReminder");
cron.schedule('0 8 * * *', () => require('./utils/documentReminders')().catch(error => console.error('Document reminders:', error.message)), { timezone: 'Asia/Dubai' });

// Socket.io connection logic
io.on("connection", (socket) => {
  console.log("A user connected:", socket.id);

  socket.on("join", (userId) => {
    socket.join(userId);
    console.log(`User ${userId} joined their personal room`);
  });

  socket.on("join-admins", () => {
    socket.join("admins");
    console.log("A user joined the admins room");
  });

  socket.on("disconnect", () => {
    console.log("User disconnected");
  });
});

app.use("/api/clinical-staff-licenses", require("./routes/clinicalStaffLicenseRoutes"));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/dashboard", require("./routes/dashboardRoutes"));
app.use("/api/departments", departmentRoutes);
app.use("/api/specialties", require("./routes/specialtyRoutes"));
app.use("/api/locations", locationRoutes);
app.use("/api/designations", designationRoutes);
app.use("/api/kpi", kpiRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/incidents", incidentRoutes);
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use("/api/risks", riskRoutes);
app.use("/api/audits", auditRoutes);
app.use("/api/compliance", complianceRoutes);
app.use("/api/audit", require("./routes/clinicalAuditRoutes"));
app.use("/api/training", require("./routes/trainingRoutes"));
app.use("/api/patient-experience", require("./routes/patientExperienceRoutes"));
app.use("/api/ipc", require("./routes/ipcRoutes"));
app.use("/api/medication", require("./routes/medicationRoutes"));
app.use("/api/fms", require("./routes/fmsRoutes"));
app.use("/api/cp", require("./routes/cpRoutes"));
app.use("/api/feedback", feedbackRoutes);
app.use("/api/qms", require("./routes/qmsRoutes"));
app.use("/api/settings", require("./routes/settingsRoutes"));
app.use("/api/ooppe", require("./routes/ooppeRoutes"));
app.use("/api/oppe", require("./routes/oppeRoutes"));

const PORT = process.env.PORT || 5000;

app.get("/", (req, res) => {
  res.send("API with Socket.io running");
});

databaseReady.then(() => {
  require('./scheduledJobs/clinicalLicenseReminder').scheduleClinicalLicenseReminders();
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});
