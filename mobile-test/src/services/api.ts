import { Platform } from 'react-native';

// Backend address for local development

const API_HOST =
  Platform.OS === 'web'
    ? 'http://127.0.0.1:8000'
    : 'http://192.168.1.111:8000';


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
};

export async function sendChatMessage(
  message: string
): Promise<ChatResponse> {
  const response = await fetch(
    `${API_BASE_URL}/chat/message`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message }),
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






