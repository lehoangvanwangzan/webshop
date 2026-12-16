import { createBrowserRouter, Navigate } from 'react-router';
import { MainLayout } from '@layouts/MainLayout';
import { AuthLayout } from '@layouts/AuthLayout';
import { AdminLayout } from '@layouts/AdminLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { AdminRoute } from './AdminRoute';
import { ROUTES } from './routes';
import { LoginPage } from '@features/auth/pages/LoginPage';
import { RegisterPage } from '@features/auth/pages/RegisterPage';
import { ForgotPasswordPage } from '@features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@features/auth/pages/ResetPasswordPage';
import { HomePage } from '@features/home/pages/HomePage';
import { BrandsPage } from '@features/brands/pages/BrandsPage';
import { CartPage } from '@features/cart/pages/CartPage';
import { CheckoutPage } from '@features/orders/pages/CheckoutPage';
import { MyOrdersPage } from '@features/orders/pages/MyOrdersPage';
import { OrderDetailPage } from '@features/orders/pages/OrderDetailPage';
import { PaymentReturnPage } from '@features/orders/pages/PaymentReturnPage';
import { AdminDashboardPage } from '@features/dashboard/pages/AdminDashboardPage';
import { AdminProductsPage } from '@features/products/pages/AdminProductsPage';
import { AdminProductCrawlerPage } from '@features/product-crawler/pages/AdminProductCrawlerPage';
import { AdminShopeePage } from '@features/shopee/pages/AdminShopeePage';
import { AdminBannersPage } from '@features/banners/pages/AdminBannersPage';
import { AdminUsersPage } from '@features/users/pages/AdminUsersPage';
import { AdminSettingsPage } from '@features/settings/pages/AdminSettingsPage';
import { AdminOrdersPage } from '@features/orders/pages/AdminOrdersPage';
import { AdminCategoriesPage } from '@features/categories/pages/AdminCategoriesPage';
import { AdminBrandsPage } from '@features/brands/pages/AdminBrandsPage';
import { ProductDetailPage } from '@features/products/pages/ProductDetailPage';
import { ProductsPage } from '@features/products/pages/ProductsPage';
import { CategoriesPage } from '@features/categories/pages/CategoriesPage';
import { ProfilePage } from '@features/profile/pages/ProfilePage';
import { WishlistPage } from '@features/wishlist/pages/WishlistPage';
import { ComparePage } from '@features/compare/pages/ComparePage';
import { WarrantyLookupPage } from '@features/warranty/pages/WarrantyLookupPage';
import { QuoteRequestPage } from '@features/quotes/pages/QuoteRequestPage';
import { QuoteViewPage } from '@features/quotes/pages/QuoteViewPage';
import { MyQuotesPage } from '@features/quotes/pages/MyQuotesPage';
import { AdminQuotesPage } from '@features/quotes/pages/AdminQuotesPage';
import { AdminCouponsPage } from '@features/coupons/pages/AdminCouponsPage';
import { AdminReviewsPage } from '@features/reviews/pages/AdminReviewsPage';
import { AdminReturnsPage } from '@features/returns/pages/AdminReturnsPage';

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: ROUTES.LOGIN, element: <LoginPage /> },
      { path: ROUTES.REGISTER, element: <RegisterPage /> },
      { path: ROUTES.FORGOT_PASSWORD, element: <ForgotPasswordPage /> },
      { path: ROUTES.RESET_PASSWORD, element: <ResetPasswordPage /> },
    ],
  },
  {
    element: <MainLayout />,
    children: [
      { path: ROUTES.HOME, element: <HomePage /> },
      { path: ROUTES.BRANDS, element: <BrandsPage /> },
      { path: ROUTES.PRODUCTS, element: <ProductsPage /> },
      { path: ROUTES.CATEGORIES, element: <CategoriesPage /> },
      { path: ROUTES.PRODUCT_DETAIL, element: <ProductDetailPage /> },
      { path: ROUTES.CART, element: <CartPage /> },
      { path: ROUTES.COMPARE, element: <ComparePage /> },
      { path: ROUTES.WARRANTY, element: <WarrantyLookupPage /> },
      { path: ROUTES.QUOTE_REQUEST, element: <QuoteRequestPage /> },
      { path: ROUTES.QUOTE_VIEW, element: <QuoteViewPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <MainLayout />,
        children: [
          { path: ROUTES.CHECKOUT, element: <CheckoutPage /> },
          { path: ROUTES.ORDERS, element: <MyOrdersPage /> },
          { path: ROUTES.ORDER_DETAIL, element: <OrderDetailPage /> },
          { path: ROUTES.PAYMENT_VNPAY_RETURN, element: <PaymentReturnPage /> },
          { path: ROUTES.PROFILE, element: <ProfilePage /> },
          { path: ROUTES.WISHLIST, element: <WishlistPage /> },
          { path: ROUTES.MY_QUOTES, element: <MyQuotesPage /> },
        ],
      },
    ],
  },
  {
    element: <AdminRoute />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { path: ROUTES.ADMIN, element: <Navigate to={ROUTES.ADMIN_DASHBOARD} replace /> },
          { path: ROUTES.ADMIN_DASHBOARD, element: <AdminDashboardPage /> },
          { path: ROUTES.ADMIN_PRODUCTS, element: <AdminProductsPage /> },
          { path: ROUTES.ADMIN_PRODUCT_CRAWLER, element: <AdminProductCrawlerPage /> },
          { path: ROUTES.ADMIN_SHOPEE, element: <AdminShopeePage /> },
          { path: ROUTES.ADMIN_BANNERS, element: <AdminBannersPage /> },
          { path: ROUTES.ADMIN_USERS, element: <AdminUsersPage /> },
          { path: ROUTES.ADMIN_ORDERS, element: <AdminOrdersPage /> },
          { path: ROUTES.ADMIN_SETTINGS, element: <AdminSettingsPage /> },
          { path: ROUTES.ADMIN_CATEGORIES, element: <AdminCategoriesPage /> },
          { path: ROUTES.ADMIN_BRANDS, element: <AdminBrandsPage /> },
          { path: ROUTES.ADMIN_COUPONS, element: <AdminCouponsPage /> },
          { path: ROUTES.ADMIN_REVIEWS, element: <AdminReviewsPage /> },
          { path: ROUTES.ADMIN_RETURNS, element: <AdminReturnsPage /> },
          { path: ROUTES.ADMIN_QUOTES, element: <AdminQuotesPage /> },
        ],
      },
    ],
  },
]);
