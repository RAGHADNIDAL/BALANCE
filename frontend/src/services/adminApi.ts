// Talks to the BALANCE backend (FastAPI) for the admin dashboard.
// The JWT is kept in sessionStorage: it is removed when the tab is closed.

// Same machine that serves the page: works on the laptop (localhost)
// and on a phone (the laptop's Wi-Fi address)
const API_URL: string =
  import.meta.env.VITE_API_URL ??
  `http://${window.location.hostname}:8000`;
const TOKEN_KEY = "balance_admin_token";

export type OverviewData = {
  admin: { id: number; full_name: string };
  kpis: {
    today_orders: number;
    yesterday_orders: number;
    today_revenue: number;
    yesterday_revenue: number;
    in_progress: number;
    customers: number;
    new_customers_week: number;
  };
  sales_week: {
    date: string;
    label: string;
    orders: number;
    revenue: number;
  }[];
  status_breakdown: {
    delivered: number;
    in_progress: number;
    cancelled: number;
    total: number;
  };
  top_meals: { name: string; quantity: number; revenue: number }[];
  recent_orders: {
    id: number;
    customer: string;
    status: string;
    total: number;
    payment_method: string;
    items_count: number;
    created_at: string;
  }[];
};

// An error that remembers the HTTP status (401 = not logged in, 403 = not admin)
export class AdminApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getAdminToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function saveAdminToken(token: string): void {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearAdminToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

async function request(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, init);
  } catch {
    // fetch only throws when the server cannot be reached at all
    throw new AdminApiError(
      0,
      "Cannot reach the server. Is the backend running on port 8000?"
    );
  }
}

async function failure(response: Response): Promise<AdminApiError> {
  let message = "Something went wrong. Please try again.";
  try {
    const body = await response.json();
    if (typeof body.detail === "string") message = body.detail;
  } catch {
    // keep the default message
  }
  return new AdminApiError(response.status, message);
}

// Log in with email + password and return the access token
export async function loginAdmin(
  email: string,
  password: string
): Promise<string> {
  const response = await request("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  if (!response.ok) throw await failure(response);

  const body = await response.json();
  return body.access_token as string;
}

// All the numbers of the dashboard (admins only)
export async function getOverview(token: string): Promise<OverviewData> {
  const response = await request("/admin/overview", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as OverviewData;
}
// ---- orders -----------------------------------------------------------
export type OrderRow = {
  id: number;
  status: string;
  total: number;
  payment_method: string;
  created_at: string;
  customer: { name: string; email: string };
  phone: string;
  item_count: number;
  first_item: string | null;
  first_image: string | null;
};

export type OrdersData = {
  page: number;
  per_page: number;
  total: number;
  pages: number;
  counts: Record<string, number>;
  orders: OrderRow[];
};

export type OrderDetail = {
  id: number;
  status: string;
  payment_method: string;
  subtotal: string;
  delivery_fee: string;
  total: string;
  delivery_address: string;
  phone: string;
  notes: string | null;
  created_at: string;
  customer: { name: string; email: string };
  items: {
    name: string;
    image_url: string | null;
    unit_price: string;
    quantity: number;
    customized: boolean;
  }[];
  events: { status: string; at: string }[];
  driver: {
    name: string;
    phone: string;
    vehicle: string;
    plate: string;
  } | null;
};

// One page of orders. status and q are optional filters.
export async function getOrders(
  token: string,
  options: { status: string; q: string; page: number }
): Promise<OrdersData> {
  const params = new URLSearchParams({ page: String(options.page) });
  if (options.status) params.set("status", options.status);
  if (options.q) params.set("q", options.q);

  const response = await request(`/admin/orders?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as OrdersData;
}

// Everything about one order
export async function getOrderDetail(
  token: string,
  orderId: number
): Promise<OrderDetail> {
  const response = await request(`/admin/orders/${orderId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as OrderDetail;
}
// Move an order to a new status (admins only)
export async function changeOrderStatus(
  token: string,
  orderId: number,
  status: string
): Promise<OrderDetail> {
  const response = await request(`/admin/orders/${orderId}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as OrderDetail;
}
// ---- customers ---------------------------------------------------------
export type CustomerRow = {
  id: number;
  name: string;
  email: string;
  auth_provider: string | null;
  joined: string;
  orders: number;
  spent: number;
  last_order: string | null;
};

export type CustomersData = {
  page: number;
  per_page: number;
  total: number;
  pages: number;
  summary: { total: number; with_orders: number; new_week: number };
  customers: CustomerRow[];
};

export type InBodyChange = {
  key: string;
  label: string;
  unit: string;
  previous: number;
  current: number;
  change: number;
  verdict: "good" | "bad" | "same";
};

export type InBodyProgress = {
  days_between: number | null;
  changes: InBodyChange[];
  overall: "improving" | "steady" | "needs_attention";
  summary: string[];
  coach_note: string | null;
};

export type CustomerDetail = {
  customer: {
    id: number;
    name: string;
    email: string;
    auth_provider: string | null;
    joined: string;
  };
  orders: {
    count: number;
    spent: number;
    average: number;
    last_order: string | null;
    recent: { id: number; status: string; total: number; created_at: string }[];
  };
  inbody: {
    count: number;
    latest: {
      id: number;
      created_at: string;
      goal: string;
      sex: string;
      values: Record<string, number>;
      fat_category: string | null;
      progress: InBodyProgress | null;
    } | null;
    scans: {
      id: number;
      created_at: string;
      goal: string;
      weight_kg: number | null;
      fat_percent: number | null;
      muscle_kg: number | null;
      overall: InBodyProgress["overall"] | null;
    }[];
  };
};

// One page of customers (q searches the name and the email)
export async function getCustomers(
  token: string,
  options: { q: string; page: number }
): Promise<CustomersData> {
  const params = new URLSearchParams({ page: String(options.page) });
  if (options.q) params.set("q", options.q);

  const response = await request(`/admin/customers?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as CustomersData;
}

// Everything about one customer (orders summary + InBody progress)
export async function getCustomerDetail(
  token: string,
  customerId: number
): Promise<CustomerDetail> {
  const response = await request(`/admin/customers/${customerId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as CustomerDetail;
}

// ---- meals -------------------------------------------------------------
export type MealRow = {
  id: number;
  name: string;
  category: string;
  meal_type: string | null;
  price: number;
  calories: number | null;
  protein_g: number | null;
  image_url: string | null;
  is_available: boolean;
};

export type MealsData = {
  page: number;
  per_page: number;
  total: number;
  pages: number;
  counts: { all: number; available: number; hidden: number };
  meals: MealRow[];
};

// Full link of a meal photo (the database keeps only the path)
export function mealImageUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

// One page of meals. visibility is "all", "available" or "hidden".
export async function getMeals(
  token: string,
  options: { visibility: string; q: string; page: number }
): Promise<MealsData> {
  const params = new URLSearchParams({
    page: String(options.page),
    visibility: options.visibility || "all",
  });
  if (options.q) params.set("q", options.q);

  const response = await request(`/admin/meals?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as MealsData;
}

// Change the price and / or show or hide one meal
export async function updateMeal(
  token: string,
  mealId: number,
  change: { price?: number; is_available?: boolean }
): Promise<MealRow> {
  const response = await request(`/admin/meals/${mealId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(change),
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as MealRow;
}
// ---- reports -----------------------------------------------------------
export type ReportKpis = {
  sales: number;
  orders: number;
  average: number;
  cancelled: number;
  cancel_rate: number;
};

export type ReportData = {
  range: { start: string; end: string; days: number };
  kpis: ReportKpis;
  previous: ReportKpis & { start: string; end: string };
  series: { date: string; label: string; orders: number; revenue: number }[];
  top_meals: { name: string; quantity: number; revenue: number }[];
  lowest_meals: { name: string; quantity: number; revenue: number }[];
  by_category: {
    name: string;
    quantity: number;
    revenue: number;
    percent: number;
  }[];
  payment: { method: string; orders: number; revenue: number }[];
};

// The report of a period. start and end are days like "2026-12-05".
export async function getReport(
  token: string,
  start: string,
  end: string
): Promise<ReportData> {
  const params = new URLSearchParams({ start, end });
  const response = await request(`/admin/reports?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw await failure(response);

  return (await response.json()) as ReportData;
}

// Download the orders of a period as a CSV file (opens in Excel)
export async function downloadOrdersCsv(
  token: string,
  start: string,
  end: string
): Promise<void> {
  const params = new URLSearchParams({ start, end });
  const response = await request(
    `/admin/reports/orders.csv?${params.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!response.ok) throw await failure(response);

  // the token is sent in a header, so a plain link cannot be used here
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `balance-orders-${start}-to-${end}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}