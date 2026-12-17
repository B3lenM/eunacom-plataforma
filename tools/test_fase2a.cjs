// Test E2E · Fase 2a: Logros (hitos) + Libro de errores (filtro y exportación PDF)
require('./_e2e.cjs')({ port: 8929, email: 'qa.f2a@eunacom.cl', checks: require('./_f2a_checks.cjs') });
