-- The catalog holds facts about the music, not translated. Articles hold the
-- stories, translated and published. See SPEC section 7.
--
-- Every table records who changed a row last (the editor's Auth0 `sub`) and when.
-- Spotify IDs are base-62, 22 characters. The spotify_* columns cache the
-- oEmbed data resolved when the row was saved, so builds never need Spotify.

-- Catalog -------------------------------------------------------------------

CREATE TABLE artists (
  id                    uuid PRIMARY KEY DEFAULT uuidv7(),
  slug                  text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name                  text NOT NULL CHECK (name <> ''),
  spotify_id            text UNIQUE CHECK (spotify_id ~ '^[0-9A-Za-z]{22}$'),
  spotify_title         text,
  spotify_thumbnail_url text,
  spotify_checked_at    timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  updated_by            text NOT NULL
);

CREATE TABLE albums (
  id                    uuid PRIMARY KEY DEFAULT uuidv7(),
  artist_id             uuid NOT NULL REFERENCES artists (id),
  slug                  text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title                 text NOT NULL CHECK (title <> ''),
  kind                  text NOT NULL CHECK (kind IN ('album', 'ep')),
  release_year          smallint CHECK (release_year BETWEEN 1900 AND 2100),
  genres                text[] NOT NULL DEFAULT '{}',
  spotify_id            text UNIQUE CHECK (spotify_id ~ '^[0-9A-Za-z]{22}$'),
  spotify_title         text,
  spotify_thumbnail_url text,
  spotify_checked_at    timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  updated_by            text NOT NULL
);

CREATE INDEX albums_artist_id_idx ON albums (artist_id);

CREATE TABLE songs (
  id                    uuid PRIMARY KEY DEFAULT uuidv7(),
  artist_id             uuid NOT NULL REFERENCES artists (id),
  album_id              uuid REFERENCES albums (id),
  slug                  text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title                 text NOT NULL CHECK (title <> ''),
  release_year          smallint CHECK (release_year BETWEEN 1900 AND 2100),
  spotify_id            text UNIQUE CHECK (spotify_id ~ '^[0-9A-Za-z]{22}$'),
  spotify_title         text,
  spotify_thumbnail_url text,
  spotify_checked_at    timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  updated_by            text NOT NULL
);

CREATE INDEX songs_artist_id_idx ON songs (artist_id);
CREATE INDEX songs_album_id_idx ON songs (album_id);

-- Articles ------------------------------------------------------------------

CREATE TABLE articles (
  id           uuid PRIMARY KEY DEFAULT uuidv7(),
  type         text NOT NULL CHECK (type IN ('album', 'song', 'artist')),
  album_id     uuid REFERENCES albums (id),
  song_id      uuid REFERENCES songs (id),
  artist_id    uuid REFERENCES artists (id),
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'published')),
  -- One article per day, whatever its type: the article of the day.
  publish_date date UNIQUE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   text NOT NULL,

  -- An article is about exactly one catalog item, of its own type. A new type
  -- adds a column here and a branch to this check.
  CONSTRAINT articles_subject_matches_type CHECK (
       (type = 'album'  AND album_id  IS NOT NULL AND song_id IS NULL  AND artist_id IS NULL)
    OR (type = 'song'   AND song_id   IS NOT NULL AND album_id IS NULL AND artist_id IS NULL)
    OR (type = 'artist' AND artist_id IS NOT NULL AND album_id IS NULL AND song_id IS NULL)
  ),
  CONSTRAINT articles_dated_unless_draft CHECK (status = 'draft' OR publish_date IS NOT NULL)
);

CREATE INDEX articles_album_id_idx ON articles (album_id);
CREATE INDEX articles_song_id_idx ON articles (song_id);
CREATE INDEX articles_artist_id_idx ON articles (artist_id);

-- The text of an article in one language. `locale` is a BCP 47 tag: en, it, pt-BR.
CREATE TABLE article_translations (
  article_id uuid NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  locale     text NOT NULL CHECK (locale ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  title      text NOT NULL CHECK (title <> ''),
  body       text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL,
  PRIMARY KEY (article_id, locale)
);

-- Related articles, chosen by the editor, in the order they are shown.
CREATE TABLE article_relations (
  article_id         uuid NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  related_article_id uuid NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  position           smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (article_id, related_article_id),
  CHECK (article_id <> related_article_id)
);

CREATE INDEX article_relations_related_article_id_idx ON article_relations (related_article_id);
