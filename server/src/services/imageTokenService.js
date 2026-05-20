import axios from 'axios';

const API_KEY = 'DUpvRFsFM5P8ybFMhyQJZhvG';
const SECRET_KEY = 'WKKX7nwmnnhPkNZFsowJQwZXcUsWI6uu';
const TOKEN_URL = 'https://aip.baidubce.com/oauth/2.0/token';

let cachedToken = null;
let tokenExpireAt = 0;
let refreshPromise = null;

async function getAccessToken() {
  if (cachedToken && Date.now() < tokenExpireAt - 120000) {
    return cachedToken;
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await axios.post(TOKEN_URL, null, {
        params: {
          grant_type: 'client_credentials',
          client_id: API_KEY,
          client_secret: SECRET_KEY,
        },
        timeout: 15000,
      });

      const { access_token, expires_in } = response.data;
      cachedToken = access_token;
      tokenExpireAt = Date.now() + (expires_in || 2592000) * 1000;
      return access_token;
    } catch (error) {
      console.error('[token] 获取失败:', error.response?.data || error.message);
      throw new Error('百度API认证失败');
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function clearToken() {
  cachedToken = null;
  tokenExpireAt = 0;
}

function cleanBase64(raw) {
  if (!raw) return '';
  return raw.replace(/^data:image\/\w+;base64,/, '');
}

export { getAccessToken, clearToken, cleanBase64 };