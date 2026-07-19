const jwt = require("jsonwebtoken");

const ACCESS_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";
const EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

function signToken(payload) {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: EXPIRES_IN });
}

function verifyToken(token) {
  return jwt.verify(token, ACCESS_SECRET);
}

module.exports = { signToken, verifyToken };
