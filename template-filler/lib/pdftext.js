// PDF -> plain text, one line per visual line. `getDocumentProxy` is injected so
// the browser can pass the vendored copy and the tests can pass node_modules'.
export async function pdfToText(bytes, getDocumentProxy) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  let text = '';
  for (let n = 1; n <= pdf.numPages; n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    let lastY = null;
    for (const it of content.items) {
      if (lastY !== null && Math.abs(it.transform[5] - lastY) > 2) text += '\n';
      text += it.str;
      if (it.hasEOL) text += '\n';
      lastY = it.transform[5];
    }
    text += '\n';
  }
  return text;
}
