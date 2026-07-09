export interface LoginRequest {
  email: string;
  password: string;
  role: string;
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export interface RegisterRequest {
  firstName: string;
  surname: string;
  phone: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  message: string;
  userId: string;
}