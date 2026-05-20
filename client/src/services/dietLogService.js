const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export async function getDietLogs(token, date) {
  const url = `${API_BASE}/diet-logs?date=${encodeURIComponent(date)}`;

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '获取饮食记录失败');
  }

  return data.data;
}

export async function createDietLog(token, logData) {
  const url = `${API_BASE}/diet-logs`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(logData),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '创建饮食记录失败');
  }

  return data.data;
}

export async function deleteDietLog(token, id) {
  const url = `${API_BASE}/diet-logs/${id}`;

  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '删除饮食记录失败');
  }

  return data;
}

export async function updateDietLog(token, id, updateData) {
  const url = `${API_BASE}/diet-logs/${id}`;

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(updateData),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || '更新饮食记录失败');
  }

  return data.data;
}

export async function estimateDietNutrition(token, params) {
  const url = `${API_BASE}/diet-logs/estimate`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });

  const data = await response.json();

  if (!data.success) {
    throw new Error(data.message || 'AI 估算失败');
  }

  return data.data;
}
