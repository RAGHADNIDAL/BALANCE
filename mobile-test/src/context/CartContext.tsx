import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
 
import type { CustomizedIngredient } from '../components/MealCustomizationCard';
 
// One item stored in the shopping cart
export type CartItem = {
  id: string;
  mealId: string;
  name: string;
  price: number;
  quantity: number;
  customization: CustomizedIngredient[];
  // Product image path from the database (optional)
  imageUrl?: string | null;
};
 
type AddCartItem = Omit<CartItem, 'id' | 'quantity'>;
 
type CartContextType = {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  addItem: (item: AddCartItem) => void;
  increaseQuantity: (id: string) => void;
  decreaseQuantity: (id: string) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
};
 
const CartContext = createContext<CartContextType | undefined>(
  undefined
);
 
export function CartProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [items, setItems] = useState<CartItem[]>([]);
 
  // Add a meal or increase an identical item's quantity
  const addItem = (newItem: AddCartItem) => {
    setItems((current) => {
      const customizationKey = JSON.stringify(
        [...newItem.customization].sort((a, b) =>
          a.id.localeCompare(b.id)
        )
      );
 
      const existing = current.find(
        (item) =>
          item.mealId === newItem.mealId &&
          JSON.stringify(
            [...item.customization].sort((a, b) =>
              a.id.localeCompare(b.id)
            )
          ) === customizationKey
      );
 
      if (existing) {
        return current.map((item) =>
          item.id === existing.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
 
      return [
        ...current,
        {
          ...newItem,
          id: `${Date.now()}-${Math.random()}`,
          quantity: 1,
        },
      ];
    });
  };
 
  const increaseQuantity = (id: string) => {
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      )
    );
  };
 
  const decreaseQuantity = (id: string) => {
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, quantity: Math.max(1, item.quantity - 1) }
          : item
      )
    );
  };
 
  const removeItem = (id: string) => {
    setItems((current) =>
      current.filter((item) => item.id !== id)
    );
  };
 
  const clearCart = () => setItems([]);
 
  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );
 
  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      ),
    [items]
  );
 
  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        subtotal,
        addItem,
        increaseQuantity,
        decreaseQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
 
// Use this hook in the chat and cart screens
export function useCart() {
  const context = useContext(CartContext);
 
  if (!context) {
    throw new Error('useCart must be used within CartProvider');
  }
 
  return context;
}
 
