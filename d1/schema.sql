CREATE TABLE cells (
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  image_url TEXT,
  link TEXT,
  owner TEXT DEFAULT '匿名用户',
  block_height INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (x, y)
);

CREATE INDEX idx_cells_x ON cells (x);
CREATE INDEX idx_cells_y ON cells (y);
