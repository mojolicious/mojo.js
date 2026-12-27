import type {UserAgentRequestOptions} from '../../types.ts';
import {BrowserResponse} from '../../response/browser.ts';
import {expandFormData} from '../../utils.ts';

export class FetchTransport {
  async request(options: UserAgentRequestOptions): Promise<BrowserResponse> {
    const formData = expandFormData(options.formData);

    return BrowserResponse.fromWeb(
      await fetch(options.url ?? '', {
        body: formData !== undefined ? formData : options.body,
        headers: options.headers,
        // Only some methods are normalized by the Fetch Standard
        method: options.method?.toUpperCase(),
        signal: options.signal
      })
    );
  }
}
