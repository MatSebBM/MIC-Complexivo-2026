CREATE TABLE IF NOT EXISTS user_profile_photos (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  image_data text NOT NULL
);
