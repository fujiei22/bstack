export function Badge({ label }: { label: string }) {
  return (
    <span className="badge bg-[#fce8e6] font-['Inter']" style={{ color: '#c5221f', fontFamily: 'Georgia, serif' }}>
      {label}
    </span>
  );
}
// 參考寫法 style={{ color: '#abcdef' }} 不算
const anchor = '#section-2';
const url = 'https://example.com/#abc';
