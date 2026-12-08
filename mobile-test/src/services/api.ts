import type { A2UIMessage } from '../a2ui/types';
import { Platform } from 'react-native';
import { getAccessToken } from './tokenStorage';

// Backend address for local development

const API_HOST =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'web'
    ? 'http://127.0.0.1:8000'
    : 'http://192.168.1.111:8000');


export const API_BASE_URL = API_HOST;

export type ApiUser = {
  id: number;
  full_name: string;
  email: string;
  auth_provider: string;
  created_at: string;
};

export type LoginResponse = {
  access_token: string;
  token_type: string;
  user: ApiUser;
};

export type HealthResponse = {
  status: string;
  service: string;
};

// Check whether the BALANCE backend is reachable
export async function checkBackendHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`);

  if (!response.ok) {
    throw new Error(
      `Backend health check failed: ${response.status}`
    );
  }

  return (await response.json()) as HealthResponse;
}

export type LoginCredentials = {
  email: string;
  password: string;
};

// Authenticate a user with the BALANCE backend
export async function loginUser(
  credentials: LoginCredentials
): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(credentials),
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('Invalid email or password');
    }

    throw new Error(`Login failed: ${response.status}`);
  }

  return (await response.json()) as LoginResponse;
}

// Log in with a Google ID token (the backend checks it with Google)
export async function loginWithGoogle(
  idToken: string,
  nonce?: string
): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ id_token: idToken, ...(nonce ? { nonce } : {}) }),
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('Invalid Google token');
    }

    if (response.status === 503) {
      throw new Error('Google sign-in is not configured');
    }

    if (response.status === 409) throw new Error('Use your existing sign-in method for this email.');
    throw new Error('Google sign in failed. Please try again.');
  }

  return (await response.json()) as LoginResponse;
}

export type RegisterCredentials = { 
  full_name: string;
  email: string;
  password: string;
};

// Create a new user account in PostgreSQL
export async function registerUser(
  credentials: RegisterCredentials
): Promise<ApiUser> {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(credentials),
  });

  if (response.status === 409) {
    throw new Error('An account with this email already exists');
  }

  if (response.status === 422) {
    throw new Error('Please check your registration details');
  }

  if (!response.ok) {
    throw new Error(`Registration failed: ${response.status}`);
  }

  return (await response.json()) as ApiUser;
}

// Retrieve the authenticated user's profile
export async function getCurrentUser(
  accessToken: string
): Promise<ApiUser | null> {
  const response = await fetch(`${API_BASE_URL}/users/me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  // The token is invalid or has expired
  if (response.status === 401 || response.status === 403) {
    return null;
  }

  // Handle unexpected server errors
  if (!response.ok) {
    throw new Error(
      `Unable to verify session: ${response.status}`
    );
  }

  return (await response.json()) as ApiUser;
}

export type Product = {
  id: number;
  category_id: number;
  category_name: string;
  category_slug: string | null;
  meal_type: string | null;
  image_url: string | null;
  customizable: boolean;
  name: string;
  description: string | null;
  price: string;
  calories: number | null;
  protein_g: string | null;
  carbs_g: string | null;
  fat_g: string | null;
  is_available: boolean;
};

export async function getProducts(): Promise<Product[]> {
  const response = await fetch(`${API_BASE_URL}/products`);

  if (!response.ok) {
    throw new Error('Failed to load products');
  }

  return (await response.json()) as Product[];
}

export type ChatProduct = {
  productId: number;
  name: string;
  description: string;
  image_url: string | null;
  price: number;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
};

export type ChatUIBlock =
  | {
      type: 'product_card';
      product: ChatProduct;
    }
  | {
      type: 'product_list';
      products: ChatProduct[];
    }
  | {
      type: 'meal_customization';
      mealId: number;
    };

export type ChatResponse = {
  text: string;
  ui: ChatUIBlock[];
  a2ui?: A2UIMessage[];
};

// One saved message restored from the server
export type SavedChatMessage = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  ui: ChatUIBlock[];
  a2ui: A2UIMessage[];
};

// Load the logged-in user's saved conversation (oldest first)
export async function getChatHistory(): Promise<SavedChatMessage[]> {
  const token = await getAccessToken();

  if (!token) {
    return [];
  }

  const response = await fetch(`${API_BASE_URL}/chat/history`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    throw new Error(`Failed to load chat history: ${response.status}`);
  }

  const data = (await response.json()) as {
    messages: SavedChatMessage[];
  };
  return data.messages;
}

// Start a new conversation: delete the saved messages
export async function clearChatHistory(): Promise<void> {
  const token = await getAccessToken();

  if (!token) {
    return;
  }

  const response = await fetch(`${API_BASE_URL}/chat/clear`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    throw new Error(`Failed to clear chat history: ${response.status}`);
  }
}

export type ChatHistoryItem = {
  role: 'user' | 'assistant';
  text: string;
  shown_products: string[];
};

export async function sendChatMessage(
  message: string,
  history: ChatHistoryItem[] = []
): Promise<ChatResponse> {
  // Logged-in users get permanent memory (the server reads the token)
  const token = await getAccessToken();

  const response = await fetch(
    `${API_BASE_URL}/chat/message`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ message, history }),
    }
  );
  

  if (!response.ok) {
    throw new Error('Failed to send chat message');
  }

  return (await response.json()) as ChatResponse;
}
 export function getProductImageUrl(
  imagePath: string | null
): string | null {
  if (!imagePath) {
    return null;
  }

  if (
    imagePath.startsWith('http://') ||
    imagePath.startsWith('https://')
  ) {
    return imagePath;
  }

  const path = imagePath.startsWith('/')
    ? imagePath
    : `/${imagePath}`;

  return `${API_BASE_URL}${path}`;
 }
 export type CustomizationIngredient = {
  ingredient_id: number;
  name: string;
  portion_g: number;
  default_portions: number;
  min_portions: number;
  max_portions: number;
  price_per_portion: number;
};

export type MealTotals = {
  serving_size_g: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  price: number;
};

export type MealCustomization = {
  product: {
    id: number;
    name: string;
    image_url: string | null;
    base_price: number;
  };
  ingredients: CustomizationIngredient[];
  totals: MealTotals;
};

export type CustomizedMealResult = {
  ingredients: {
    ingredient_id: number;
    name: string;
    portions: number;
    grams: number;
  }[];
  totals: MealTotals;
  price_change: number;
};

export async function getMealCustomization(
  productId: number
): Promise<MealCustomization> {
  const response = await fetch(
    `${API_BASE_URL}/meals/${productId}/customization`
  );
  if (!response.ok) {
    throw new Error('Failed to load meal customization');
  }
  return (await response.json()) as MealCustomization;
}

export async function customizeMeal(
  productId: number,
  portions: Record<number, number>
): Promise<CustomizedMealResult> {
  const response = await fetch(
    `${API_BASE_URL}/meals/${productId}/customize`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portions }),
    }
  );
  if (!response.ok) {
    throw new Error('Failed to calculate customized meal');
  }
  return (await response.json()) as CustomizedMealResult;
}

// Voice: send a short recording, get the spoken words back as text
export async function transcribeAudio(
  audioBase64: string,
  mimeType: string
): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/chat/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio_base64: audioBase64, mime_type: mimeType }),
  });

  if (!response.ok) {
    throw new Error('Transcription failed');
  }

  const data = (await response.json()) as { text: string };
  return (data.text ?? '').trim();
}


// InBody: send a photo of the result sheet, get the numbers back
export type InBodyValues = {
  weight_kg: number | null;
  muscle_kg: number | null;
  fat_percent: number | null;
  right_arm: number | null;
  left_arm: number | null;
  trunk: number | null;
  right_leg: number | null;
  left_leg: number | null;
};

export type InBodyReadResult = {
  is_inbody_report: boolean;
  values: InBodyValues;
  missing: string[];
};

export async function readInBodyImage(
  imageBase64: string,
  mimeType: string
): Promise<InBodyReadResult> {
  const response = await fetch(`${API_BASE_URL}/inbody/read`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image_base64: imageBase64, mime_type: mimeType }),
  });

  if (!response.ok) {
    throw new Error('Could not read the InBody image');
  }

  return (await response.json()) as InBodyReadResult;
}


// InBody report (all numbers are calculated by the server code)
export type InBodySex = 'male' | 'female';
export type InBodyGoal = 'lose_fat' | 'build_muscle' | 'maintain';

export type InBodyNote = { kind: 'good' | 'warn'; text: string };

export type AdviceProduct = {
  id: number;
  name: string;
  image_url: string | null;
  price: number;
  calories: number;
  protein_g: number;
  highlight: string; // for example "+32g protein"
  protein_share_percent: number;
};

export type InBodyAdvice = {
  focus: 'protein' | 'energy' | 'balance';
  headline: string;
  reason: string;
  daily: { protein_g: number; calories: number };
  per_meal: { protein_g: number; calories: number };
  products: AdviceProduct[];
};

export type InBodyChange = {
  key: string;
  label: string;
  unit: string;
  previous: number;
  current: number;
  change: number;
  verdict: 'good' | 'bad' | 'same';
};

// The comparison with the previous scan (numbers come from server code,
// only coach_note is written by the AI)
export type InBodyProgress = {
  days_between: number | null;
  changes: InBodyChange[];
  good_count: number;
  bad_count: number;
  overall: 'improving' | 'steady' | 'needs_attention';
  best: string | null;
  worst: string | null;
  summary: string[];
  coach_note: string | null;
};

export type InBodyReport = {
  saved?: boolean;
  record_id?: number;
  progress?: InBodyProgress | null;
  recommendations?: InBodyAdvice | null;  segments: {
    key: string;
    label: string;
    value: number;
    status: 'low' | 'normal' | 'high';
  }[];
  insights: InBodyNote[];
  exercises: string[];
  fat: { percent: number; category: string };
  nutrition: {
    goal: InBodyGoal;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    notes: InBodyNote[];
    disclaimer: string;
  };
};

export async function getInBodyReport(
  values: Record<string, number>,
  sex: InBodySex,
  goal: InBodyGoal
): Promise<InBodyReport> {
   // Logged-in users get the scan saved and compared (server reads the token)
  const token = await getAccessToken();

  const response = await fetch(`${API_BASE_URL}/inbody/report`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ values, sex, goal }),
  });

  if (!response.ok) {
    throw new Error('Could not build the InBody report');
  }

  return (await response.json()) as InBodyReport;
}

// The saved InBody scans of the logged-in user (newest first)
export type InBodyHistoryItem = {
  id: number;
  created_at: string;
  goal: InBodyGoal;
  weight_kg: number | null;
  fat_percent: number | null;
  muscle_kg: number | null;
  overall: InBodyProgress['overall'] | null;
};

export type InBodyRecord = {
  id: number;
  created_at: string;
  values: Record<string, number>;
  report: InBodyReport;
};

async function authedGet<T>(path: string): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Please log in first');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    throw new Error('Could not load your InBody data');
  }

  return (await response.json()) as T;
}

export async function getInBodyHistory(): Promise<InBodyHistoryItem[]> {
  const data = await authedGet<{ records: InBodyHistoryItem[] }>(
    '/inbody/history'
  );
  return data.records;
}

export function getInBodyRecord(id: number): Promise<InBodyRecord> {
  return authedGet<InBodyRecord>(`/inbody/records/${id}`);
}
// Voice reply: ask the server (Gemini TTS) to read a text aloud.
// Returns a full link to the audio file.
export async function requestSpeech(text: string): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/chat/speak`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    throw new Error('Could not create the voice');
  }

  const data = (await response.json()) as { audio_url: string };
  return `${API_BASE_URL}${data.audio_url}`;
}
// ---------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------
export type OrderStage =
  | 'confirmed'
  | 'preparing'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered';

export type OrderStatus = OrderStage | 'cancelled';

export type OrderDriver = {
  name: string;
  phone: string;
  vehicle: string;
  plate: string;
};

export type OrderItem = {
  product_id: number | null;
  name: string;
  image_url: string | null;
  unit_price: string;
  quantity: number;
  customized: boolean;
};

export type Order = {
  id: number;
  status: OrderStatus;
  stage_index: number; // -1 when cancelled
  stages: OrderStage[];
  minutes_left: number;
  payment_method: 'cash' | 'card';
  subtotal: string;
  delivery_fee: string;
  total: string;
  delivery_address: string;
  delivery_lat: number | null;
  delivery_lng: number | null;
  phone: string;
  notes: string | null;
  created_at: string;
  items: OrderItem[];
  events: { status: OrderStatus; at: string }[];
  driver: OrderDriver | null;
};

export type OrderSummary = {
  id: number;
  status: OrderStatus;
  total: string;
  created_at: string;
  item_count: number;
  first_item: string | null;
  first_image: string | null;
};

// What the phone sends: meals and quantities, never prices
export type OrderLineInput = {
  product_id: number;
  quantity: number;
  portions?: Record<number, number>;
};

export type NewOrderInput = {
  items: OrderLineInput[];
  payment_method: 'cash' | 'card';
  delivery_address: string;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  phone: string;
  notes?: string | null;
};

// Turn the shopping cart into order lines
export function cartToOrderLines(
  items: {
    mealId: string;
    quantity: number;
    customization: { id: string; portions?: number }[];
  }[]
): OrderLineInput[] {
  return items.map((item) => {
    const productId = Number(item.mealId.replace('product-', ''));

    const line: OrderLineInput = {
      product_id: productId,
      quantity: item.quantity,
    };

    // A customized meal: send the portions of every ingredient
    const portions: Record<number, number> = {};
    for (const part of item.customization) {
      if (part.portions !== undefined) {
        portions[Number(part.id)] = part.portions;
      }
    }
    if (Object.keys(portions).length > 0) {
      line.portions = portions;
    }

    return line;
  });
}

// Call an order endpoint with the user's token and a readable error
async function orderRequest<T>(
  path: string,
  method: 'GET' | 'POST',
  body?: unknown
): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Please log in again.');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    let message = 'Something went wrong with your order.';
    try {
      const data = await response.json();
      if (typeof data?.detail === 'string') {
        message = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
        message = String(data.detail[0].msg);
      }
    } catch {
      // keep the default message
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export function createOrder(input: NewOrderInput): Promise<Order> {
  return orderRequest<Order>('/orders', 'POST', input);
}

export function getOrder(orderId: number): Promise<Order> {
  return orderRequest<Order>(`/orders/${orderId}`, 'GET');
}

export function getMyOrders(): Promise<OrderSummary[]> {
  return orderRequest<OrderSummary[]>('/orders', 'GET');
}

export function cancelOrder(orderId: number): Promise<Order> {
  return orderRequest<Order>(`/orders/${orderId}/cancel`, 'POST', {});
}
// ---------------------------------------------------------------------
// Forgot password
// ---------------------------------------------------------------------

// Ask the server to email a 6-digit code (same answer for any email)
export async function forgotPassword(email: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });

  if (response.status === 422) {
    throw new Error('Please enter a valid email address.');
  }
  if (!response.ok) {
    throw new Error('Could not send the code. Please try again.');
  }
}

// Send the code and the new password
export async function resetPassword(
  email: string,
  code: string,
  newPassword: string
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code, new_password: newPassword }),
  });

  if (response.status === 400) {
    throw new Error('Invalid or expired code.');
  }
  if (response.status === 422) {
    throw new Error('Enter the 6-digit code and a password of 8+ characters.');
  }
  if (!response.ok) {
    throw new Error('Could not reset the password. Please try again.');
  }
}
// ---------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------
export type DashboardData = {
  user: { full_name: string };
  totals: {
    orders_count: number;
    meals_count: number;
    total_spent: number;
    streak_days: number;
  };
  this_week: {
    meals: number;
    meals_last_week: number;
    calories: number;
    protein_g: number;
  };
  week: { date: string; calories: number; protein_g: number }[];
  meal_mix: { type: string; count: number; percent: number }[];
  top_meals: { name: string; image_url: string | null; count: number }[];
  recent_orders: OrderSummary[];
};

// Everything the dashboard shows, calculated by the server
export function getDashboard(): Promise<DashboardData> {
  return orderRequest<DashboardData>('/dashboard/me', 'GET');
}

export type GoogleAuthConfig = { configured: boolean; web_client_id: string | null };
export async function getGoogleAuthConfig(): Promise<GoogleAuthConfig> {
  const response = await fetch(`${API_BASE_URL}/auth/google/config`);
  if (!response.ok) throw new Error('Unable to load Google sign-in. Please try again.');
  return response.json() as Promise<GoogleAuthConfig>;
}
