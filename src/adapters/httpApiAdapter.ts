import { AlbumMeta, DataSourceAdapter } from '../core/types';

/**
 * Architecture B Adapter: connects to a user-configured, CORS-enabled
 * lightweight authorized backend API. Never stores secrets or tokens in frontend code.
 */
export class HttpApiDataSourceAdapter implements DataSourceAdapter {
  readonly name = 'http-authorized-api';

  constructor(private readonly baseUrl: string) {
    if (!baseUrl) {
      throw new Error('未配置授权数据源 API 地址');
    }
  }

  async fetchAlbumMeta(comicId: string, signal?: AbortSignal): Promise<AlbumMeta> {
    const endpoint = `${this.baseUrl.replace(/\/$/, '')}/api/v1/albums/${encodeURIComponent(comicId)}`;
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal
    });

    if (response.status === 404) {
      throw new Error(`未找到编号为 ${comicId} 的漫画`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('当前内容受访问控制限制，未获授权访问');
    }
    if (response.status === 429) {
      throw new Error('请求过于频繁，请稍后再试');
    }
    if (!response.ok) {
      throw new Error(`获取漫画信息失败 (HTTP ${response.status})`);
    }

    const data = (await response.json()) as AlbumMeta;
    return data;
  }

  async fetchImageBytes(url: string, signal?: AbortSignal): Promise<Uint8Array> {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      signal
    });

    if (!response.ok) {
      throw new Error(`图片下载失败 (HTTP ${response.status})`);
    }

    const buffer = await response.arrayBuffer();
    return new Uint8Array(buffer);
  }
}
