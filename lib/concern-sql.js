// SQL fragment: the photo lives in the database, so photo_path is a URL to the photo endpoint
// (it changes whenever the concern is edited, so browsers never show a stale photo).
export const PHOTO_PATH_SQL = `
  CASE WHEN EXISTS (SELECT 1 FROM concern_photos cp WHERE cp.concern_id = concerns.id)
       THEN 'api/photo?id=' || concerns.id || '&v=' || EXTRACT(EPOCH FROM concerns.updated_at)::bigint
       ELSE NULL END`
