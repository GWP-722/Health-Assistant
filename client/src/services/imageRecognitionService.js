const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export async function baiduDishRecognize(token, imageBase64) {
  const url = `${API_BASE}/image-recognition/baidu-recognize`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ image: imageBase64 }),
  });
  const data = await response.json();
  if (!data.success) throw new Error(data.message || '百度识别失败');
  return data.data;
}