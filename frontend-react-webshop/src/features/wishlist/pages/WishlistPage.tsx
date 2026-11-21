import { Link } from 'react-router';
import { Breadcrumb, Button, Empty, Spin } from 'antd';
import { HeartOutlined, HomeOutlined } from '@ant-design/icons';
import { ROUTES } from '@routes/routes';
import { COLORS } from '@shared/constants/colors';
import { ProductCard } from '@features/home/components/ProductCard';
import '@features/home/styles/ProductGrid.css';
import { useWishlist } from '../hooks/useWishlist';

export function WishlistPage() {
  const { data: items, isLoading, isError, refetch } = useWishlist();

  return (
    <div className="py-4">
      <Breadcrumb
        style={{ marginBottom: 16, fontSize: 13 }}
        items={[
          { title: <Link to={ROUTES.HOME}><HomeOutlined /> Trang chủ</Link> },
          { title: <span className="text-gray-500">Sản phẩm yêu thích</span> },
        ]}
      />
      <div className="flex items-center gap-3 mb-4">
        <h1 className="text-xl font-bold text-gray-800 m-0">
          Sản phẩm yêu thích {items && items.length > 0 && <span className="text-gray-400 font-normal text-base">({items.length})</span>}
        </h1>
        <div className="flex-1 h-0.5 rounded" style={{ background: COLORS.primary }} />
      </div>

      {isLoading ? (
        <div className="py-24 flex justify-center"><Spin size="large" /></div>
      ) : isError ? (
        <div className="py-24 text-center">
          <p className="text-gray-500 mb-4">Không tải được danh sách yêu thích.</p>
          <Button onClick={() => refetch()}>Thử lại</Button>
        </div>
      ) : !items || items.length === 0 ? (
        <div className="py-16">
          <Empty
            image={<HeartOutlined style={{ fontSize: 64, color: '#d1d5db' }} />}
            description="Bạn chưa lưu sản phẩm nào. Bấm biểu tượng trái tim trên sản phẩm để lưu lại."
          >
            <Link to={ROUTES.PRODUCTS}>
              <Button type="primary" style={{ background: COLORS.primary }}>Xem sản phẩm</Button>
            </Link>
          </Empty>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-5">
          {items.map((i) => (
            <div key={i.id} className={i.product.is_active === 1 ? '' : 'opacity-60'}>
              <ProductCard product={i.product} />
              {i.product.is_active !== 1 && <p className="text-xs text-red-500 mt-1 text-center">Sản phẩm đã ngừng bán</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
