/*
 * Legacy entry point.
 *
 * The service worker now lives at /sw.js - it does PWA installability, the
 * offline shell and the same Firebase push handling. Two workers cannot both
 * own the "/" scope, so there is exactly one real worker.
 *
 * Installs that registered this file before the change keep working: this
 * shim simply loads the real one.
 */
importScripts('/sw.js');
