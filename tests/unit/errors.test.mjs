import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DiagnosticCollector,
  DiagnosticError,
  MAX_YEAR,
  MIN_YEAR,
  RULES,
  ValidationError,
  formatDiagnostic,
  formatDiagnostics,
  formatReport,
} from '../../src/core/errors/diagnostics.mjs';
