<?php
/**
 * GET /api/me.php
 * Returns the currently signed-in staff member's session profile.
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('GET');
$user = requireAuth();

jsonSuccess($user);
