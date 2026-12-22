-- Only on the disposable recovered cluster, after checking the restored tasks.
INSERT INTO kompass.tasks (workspace_id, title, description, priority, archived, status, completed_at, due_date)
SELECT w.id, 'Fixture ' || n, repeat('Synthetic history. ', 15), 'normal',
       n <= 350,
       CASE WHEN n <= 400 AND n > 350 THEN 'paused'
            WHEN n <= 475 THEN 'completed' ELSE 'inbox' END,
       CASE WHEN n <= 350 OR n BETWEEN 401 AND 475 THEN now() END,
       current_date - n
FROM kompass.workspaces w CROSS JOIN generate_series(1,500) n;
ANALYZE kompass.tasks;
