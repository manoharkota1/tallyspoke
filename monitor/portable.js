'use strict';

function startImport() {
  const input = get('transcripts');
  const message = get('fileMessage');
  const trigger = get('choose');
  trigger.onclick = () => input.click();
  get('reset').onclick = () => location.reload();
  input.onchange = async () => {
    const files = Array.from(input.files);
    input.value = '';
    if (!files.length) return;
    if (files.reduce((n,file) => n + file.size,0) > 32 * 1024 ** 2) {
      message.textContent = 'Choose up to 32 MiB of session files at a time.';
      return;
    }
    trigger.disabled = true;
    message.textContent = 'Reading sessions…';
    try {
      const sources = await Promise.all(files.map(async file => ({name:file.name,text:await file.text()})));
      const result = fileSnapshot(sources, identifier =>
        sessionParser({ identifier, knownModel, codex, claude, gemini }));
      if (!result.rows.length) {
        message.textContent = 'No session usage found. For CLI summary exports, use the export reader below.';
        return;
      }
      get('range').value = '0';
      await update(result);
      if (!selection) throw new Error();
      message.textContent = '';
      get('landing').hidden = true;
      get('report').hidden = get('reset').hidden = false;
      document.body.classList.remove('waiting');
      get('title').focus();
    } catch {
      message.textContent = 'Could not read this selection. Check the file format and recorded dates.';
    } finally {
      trigger.disabled = false;
    }
  };
}
