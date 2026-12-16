--media table
CREATE TABLE IF NOT EXISTS media(
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), --discuss if uuid or serial key
    media_type TEXT NOT NULL CHECK (media_type IN ('image', 'document')),
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    file_data BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

--users table
CREATE TABLE IF NOT EXISTS users(
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

--workspaces storage table
CREATE TABLE IF NOT EXISTS workspaces(
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- quick notes table
CREATE TABLE IF NOT EXISTS quick_notes(
    id SERIAL PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

--pins storage table
CREATE TABLE IF NOT EXISTS pins(
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, --here, deleting a board automatically deletes all its pins
    item_type TEXT NOT NULL CHECK(item_type IN ('media', 'note')),
    x DOUBLE PRECISION NOT NULL DEFAULT 0,
    y DOUBLE PRECISION NOT NULL DEFAULT 0,
    placed BOOLEAN NOT NULL DEFAULT FALSE, --tray versus corkboard
    width DOUBLE PRECISION NOT NULL DEFAULT 185, --this matches the default pin width assigned in the JSX for this page
    height DOUBLE PRECISION NOT NULL DEFAULT 130, --same reason as the above, consistent with the page JSX
    media_id UUID REFERENCES media(id) on DELETE SET NULL,
    note_content TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

--drawing table
CREATE TABLE IF NOT EXISTS strokes(
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    points JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS strokes_workspace_index ON strokes(workspace_id);
CREATE INDEX IF NOT EXISTS workspaces_user_updated_idx ON workspaces(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS pins_workspace_created_idx ON pins(workspace_id, created_at ASC);
CREATE INDEX IF NOT EXISTS quick_notes_workspace_created_idx ON quick_notes(workspace_id, created_at ASC);
CREATE INDEX IF NOT EXISTS pins_media_id_idx ON pins(media_id) WHERE media_id IS NOT NULL;