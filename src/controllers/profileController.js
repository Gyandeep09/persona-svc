const pool = require("../config/db");
const {
  isValidUsername,
  isValidMobileNumber,
  isValidDateOfBirth,
} = require("../utils/validators");

const ALLOWED_FIELDS = [
  "display_name",
  "username",
  "bio",
  "mobile_number",
  "date_of_birth",
  "address",
  "preferences",
  "avatar_url",
];
const JSON_FIELDS = ["address", "preferences"];

const validateFields = (body) => {
  if (body.username !== undefined && !isValidUsername(body.username)) {
    return "Username must be 3-30 characters, letters/numbers/underscores only.";
  }
  if (
    body.mobile_number !== undefined &&
    !isValidMobileNumber(body.mobile_number)
  ) {
    return "Mobile number must be 7-15 digits, optionally prefixed with +.";
  }
  if (
    body.date_of_birth !== undefined &&
    !isValidDateOfBirth(body.date_of_birth)
  ) {
    return "Date of birth must be a valid, past date.";
  }
  return null;
};

const createProfile = async (req, res) => {
  const user_id = req.user.id;
  const {
    display_name,
    username,
    bio,
    mobile_number,
    date_of_birth,
    address,
    preferences,
  } = req.body;

  const validationError = validateFields(req.body);
  if (validationError) {
    return res.status(400).json({ status: "error", message: validationError });
  }

  try {
    const result = await pool.query(
      `INSERT INTO user_profiles
                (user_id, display_name, username, bio, mobile_number, date_of_birth, address, preferences)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
      [
        user_id,
        display_name || null,
        username || null,
        bio || null,
        mobile_number || null,
        date_of_birth || null,
        address ? JSON.stringify(address) : "{}",
        preferences ? JSON.stringify(preferences) : "{}",
      ],
    );
    res.status(201).json({ status: "ok", profile: result.rows[0] });
  } catch (err) {
    if (err.code === "23505") {
      if (err.constraint === "user_profiles_username_key") {
        return res
          .status(409)
          .json({
            status: "error",
            message: "That username is already taken.",
          });
      }
      return res
        .status(409)
        .json({
          status: "error",
          message: "A profile already exists for this user.",
        });
    }
    console.error("[User-Profile] DB insert error:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to create profile." });
  }
};

const getMyProfile = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM user_profiles WHERE user_id = $1`,
      [req.user.id],
    );
    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({
          status: "error",
          message: "Profile not found. Create one first.",
        });
    }
    res.status(200).json({ status: "ok", profile: result.rows[0] });
  } catch (err) {
    console.error("[User-Profile] DB fetch error:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to retrieve profile." });
  }
};

const getPublicProfile = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT user_id, display_name, username, bio, avatar_url, created_at
             FROM user_profiles WHERE user_id = $1`,
      [req.params.userId],
    );
    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ status: "error", message: "Profile not found." });
    }
    res.status(200).json({ status: "ok", profile: result.rows[0] });
  } catch (err) {
    console.error("[User-Profile] DB fetch error:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to retrieve profile." });
  }
};

const performUpdate = async (targetUserId, body) => {
  const validationError = validateFields(body);
  if (validationError) return { error: 400, message: validationError };

  const fieldsToUpdate = Object.keys(body).filter((key) =>
    ALLOWED_FIELDS.includes(key),
  );
  if (fieldsToUpdate.length === 0)
    return { error: 400, message: "No valid fields provided to update." };

  const setClauses = fieldsToUpdate.map(
    (field, index) => `${field} = $${index + 1}`,
  );
  const values = fieldsToUpdate.map((field) =>
    JSON_FIELDS.includes(field) ? JSON.stringify(body[field]) : body[field],
  );
  values.push(targetUserId);

  const query = `UPDATE user_profiles SET ${setClauses.join(", ")}, updated_at = NOW()
                    WHERE user_id = $${values.length} RETURNING *`;

  const result = await pool.query(query, values);
  if (result.rows.length === 0)
    return { error: 404, message: "Profile not found. Create one first." };
  return { profile: result.rows[0] };
};

const updateMyProfile = async (req, res) => {
  try {
    const outcome = await performUpdate(req.user.id, req.body);
    if (outcome.error)
      return res
        .status(outcome.error)
        .json({ status: "error", message: outcome.message });
    res.status(200).json({ status: "ok", profile: outcome.profile });
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ status: "error", message: "That username is already taken." });
    }
    console.error("[User-Profile] DB update error:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to update profile." });
  }
};

const performDelete = async (targetUserId) => {
  const result = await pool.query(
    `DELETE FROM user_profiles WHERE user_id = $1 RETURNING id`,
    [targetUserId],
  );
  return result.rows.length > 0;
};

const deleteMyProfile = async (req, res) => {
  try {
    const deleted = await performDelete(req.user.id);
    if (!deleted)
      return res
        .status(404)
        .json({ status: "error", message: "Profile not found." });
    res.status(200).json({ status: "ok", message: "Profile deleted." });
  } catch (err) {
    console.error("[User-Profile] DB delete error:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to delete profile." });
  }
};

const getAdminProfile = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM user_profiles WHERE user_id = $1`,
      [req.params.userId],
    );
    if (result.rows.length === 0)
      return res
        .status(404)
        .json({ status: "error", message: "Profile not found." });
    res.status(200).json({ status: "ok", profile: result.rows[0] });
  } catch (err) {
    console.error("[User-Profile] Admin fetch error:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to retrieve profile." });
  }
};

const updateAdminProfile = async (req, res) => {
  try {
    const outcome = await performUpdate(req.params.userId, req.body);
    if (outcome.error)
      return res
        .status(outcome.error)
        .json({ status: "error", message: outcome.message });
    res.status(200).json({ status: "ok", profile: outcome.profile });
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ status: "error", message: "That username is already taken." });
    }
    console.error("[User-Profile] Admin update error:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to update profile." });
  }
};

const deleteAdminProfile = async (req, res) => {
  try {
    const deleted = await performDelete(req.params.userId);
    if (!deleted)
      return res
        .status(404)
        .json({ status: "error", message: "Profile not found." });
    res
      .status(200)
      .json({ status: "ok", message: "Profile deleted by admin." });
  } catch (err) {
    console.error("[User-Profile] Admin delete error:", err);
    res
      .status(500)
      .json({ status: "error", message: "Failed to delete profile." });
  }
};

const checkUsernameAvailability = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 1 FROM user_profiles WHERE username = $1`,
      [req.params.username],
    );
    res.status(200).json({ status: "ok", available: result.rows.length === 0 });
  } catch (err) {
    console.error("[User-Profile] Username check error:", err);
    res
      .status(500)
      .json({
        status: "error",
        message: "Failed to check username availability.",
      });
  }
};

module.exports = {
  createProfile,
  getMyProfile,
  getPublicProfile,
  updateMyProfile,
  deleteMyProfile,
  getAdminProfile,
  updateAdminProfile,
  deleteAdminProfile,
  checkUsernameAvailability,
};
