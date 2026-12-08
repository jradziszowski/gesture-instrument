export function downloadJson(filename: string, data: unknown, pretty = false) {
  const blob = new Blob([JSON.stringify(data, null, pretty ? 2 : undefined)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function readJsonFile(file: File): Promise<unknown> {
  return JSON.parse(await file.text());
}
