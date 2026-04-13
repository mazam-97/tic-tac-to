type BlockProps = {
  value: string | null;
  onClick: () => void;
  id: string;
  isWinning?: boolean;
  winner: string | null;
};

export default function Block({ value, onClick, id, isWinning = false, winner }: BlockProps) {
  const winningClass = isWinning ? (winner === "X" ? " winning-x" : " winning-o") : "";
  return (
    <button className={`block${winningClass}`} onClick={onClick} id={id}>
      {value}
    </button>
  );
}
