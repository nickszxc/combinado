-- Índice global do Combinado. O conteúdo dos grupos mora nos Durable Objects (ver docs/BANCO-DE-DADOS.md).
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nome TEXT NOT NULL,
  usuario TEXT NOT NULL UNIQUE COLLATE NOCASE,
  foto TEXT,
  bio TEXT NOT NULL DEFAULT '',
  google_sub TEXT UNIQUE,
  tem_senha INTEGER NOT NULL DEFAULT 1,
  criado INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessoes (
  hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  aparelho TEXT NOT NULL DEFAULT '',
  criado INTEGER NOT NULL,
  visto INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessoes_user ON sessoes(user_id);
CREATE TABLE IF NOT EXISTS participacoes (
  user_id TEXT NOT NULL,
  space_id TEXT NOT NULL,
  tipo TEXT NOT NULL,          -- pessoal | grupo | privada
  papel TEXT NOT NULL,         -- dono | admin | moderador | membro
  entrou INTEGER NOT NULL,
  PRIMARY KEY (user_id, space_id)
);
CREATE INDEX IF NOT EXISTS part_space ON participacoes(space_id);
CREATE TABLE IF NOT EXISTS convites (
  codigo TEXT PRIMARY KEY,
  space_id TEXT NOT NULL,
  por TEXT NOT NULL,
  para TEXT,                   -- quando o convite é para uma pessoa específica
  criado INTEGER NOT NULL,
  expira INTEGER NOT NULL,
  usos INTEGER NOT NULL DEFAULT 0,
  max_usos INTEGER NOT NULL DEFAULT 50
);
CREATE INDEX IF NOT EXISTS convites_space ON convites(space_id);
CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS temporarios (chave TEXT PRIMARY KEY, valor TEXT NOT NULL, expira INTEGER NOT NULL);
