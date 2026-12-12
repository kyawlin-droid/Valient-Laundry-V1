<?php

require_once __DIR__ . '/../config/database.php';

try {
    $pdo = getPDO();

    echo "Database connection successful!";

} catch (PDOException $e) {
    echo "Database connection failed: " . $e->getMessage();
}