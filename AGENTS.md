# Architecture rules

- Keep MAG grouping and output ordering in the browser-safe MAG converter, with regression tests alongside it, so uploads and downloads share the same rules without sending spreadsheet data to a server.
- Keep insurer parsing and insurer-specific grouping/export in the browser-safe insurer converter (PDF text via pdfjs loaded on demand), with tests alongside, so statements never leave the browser and PDF/Excel inputs share the same rules.
