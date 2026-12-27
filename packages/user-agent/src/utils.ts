import type {UserAgentRequestOptions} from './types.ts';

export function expandFormData(data: UserAgentRequestOptions['formData']): FormData | undefined {
  if (data === undefined || data instanceof FormData) return data;

  const formData = new FormData();
  for (const [name, value] of Object.entries(data)) {
    if (typeof value === 'string') {
      formData.append(name, value);
    } else {
      const {content, filename} = value;
      if (content === undefined) continue;
      const type = value.type ?? (content instanceof Blob ? content.type : undefined);
      formData.append(name, new Blob([content], {type}), filename);
    }
  }

  return formData;
}
