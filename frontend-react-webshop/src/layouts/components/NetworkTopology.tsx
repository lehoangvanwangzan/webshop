import styles from '../AuthLayout.module.css';

/** Các nhóm hàng chính của cửa hàng, nối về một bộ định tuyến trung tâm */
const NODES = [
  { label: 'Wi-Fi', x: 70, y: 58 },
  { label: 'Switch', x: 200, y: 30 },
  { label: 'Firewall', x: 330, y: 58 },
  { label: 'NAS', x: 70, y: 262 },
  { label: 'Camera', x: 200, y: 290 },
  { label: 'Server', x: 330, y: 262 },
];
const CORE = { x: 200, y: 160 };

/**
 * Sơ đồ mạng trang trí ở cột thương hiệu trang đăng nhập.
 * Đường nối tự vẽ một lần khi mở trang (tắt khi người dùng bật giảm chuyển động).
 */
export function NetworkTopology() {
  return (
    <svg className={styles.topology} viewBox="0 0 400 320" role="img" aria-label="Sơ đồ mạng: bộ định tuyến trung tâm nối tới Wi-Fi, Switch, Firewall, NAS, Camera và Server">
      {NODES.map((n, i) => (
        <line
          key={`l-${n.label}`}
          className={styles.link}
          style={{ animationDelay: `${120 + i * 90}ms` }}
          x1={CORE.x}
          y1={CORE.y}
          x2={n.x}
          y2={n.y}
          pathLength={1}
        />
      ))}

      {/* Bộ định tuyến trung tâm: thân máy + hàng cổng */}
      <g className={styles.core}>
        <rect x={CORE.x - 54} y={CORE.y - 20} width={108} height={40} rx={6} />
        {[0, 1, 2, 3, 4, 5].map((p) => (
          <rect key={p} className={styles.port} x={CORE.x - 40 + p * 14} y={CORE.y - 2} width={9} height={8} rx={1.5} />
        ))}
        <circle className={styles.led} cx={CORE.x - 40} cy={CORE.y - 10} r={2.5} />
      </g>

      {NODES.map((n, i) => (
        <g key={n.label} className={styles.node} style={{ animationDelay: `${520 + i * 90}ms` }}>
          <circle cx={n.x} cy={n.y} r={7} />
          <text x={n.x} y={n.y < CORE.y ? n.y - 16 : n.y + 26} textAnchor="middle">
            {n.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
