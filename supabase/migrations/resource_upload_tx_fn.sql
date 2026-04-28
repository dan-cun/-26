CREATE OR REPLACE FUNCTION apply_resource_upload_event(
  p_file_name TEXT,
  p_file_type TEXT,
  p_upload_time TIMESTAMPTZ,
  p_user_id TEXT,
  p_course_id TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_course_id IS NULL OR length(trim(p_course_id)) = 0 THEN
    RETURN;
  END IF;

  IF p_course_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    UPDATE courses
    SET
      last_resource_at = p_upload_time,
      resource_count = COALESCE(resource_count, 0) + 1,
      updated_at = p_upload_time
    WHERE id = p_course_id::uuid;
  END IF;

  INSERT INTO course_runtime_stats(course_id, last_resource_at, resource_count, updated_at)
  VALUES (p_course_id, p_upload_time, 1, p_upload_time)
  ON CONFLICT (course_id)
  DO UPDATE SET
    last_resource_at = EXCLUDED.last_resource_at,
    resource_count = course_runtime_stats.resource_count + 1,
    updated_at = EXCLUDED.updated_at;

  INSERT INTO operation_logs(action, actor_id, course_id, payload, created_at)
  VALUES (
    'resource:uploaded',
    p_user_id,
    p_course_id,
    jsonb_build_object(
      'fileName', p_file_name,
      'fileType', p_file_type,
      'uploadTime', p_upload_time,
      'userId', p_user_id,
      'courseId', p_course_id
    ),
    p_upload_time
  );
END;
$$;
