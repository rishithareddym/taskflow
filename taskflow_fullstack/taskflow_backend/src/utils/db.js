const mongoose = require("mongoose");
const dns = require("dns");

// Node's built-in DNS resolver (c-ares) sometimes fails to resolve the
// `mongodb+srv://` SRV record even when the OS resolver (nslookup) works fine —
// this is a common issue on Windows, especially behind VPNs, corporate networks,
// or certain routers. Pointing Node explicitly at public DNS servers fixes it in
// almost all cases. This only affects this Node process, not your system settings.
try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (err) {
  console.warn("[db] could not override DNS servers, continuing with system defaults:", err.message);
}

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set in environment variables");
  }
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB_NAME || "taskflow",
  });
  console.log(`[db] connected -> ${mongoose.connection.host}/${mongoose.connection.name}`);
}

module.exports = { connectDB };
