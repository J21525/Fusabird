import './Hummingbird.css';

// Fusa, the hummingbird of the logo, flying in place while something loads. Same drawing as public/images/symbol.svg
function Hummingbird({ size = 120 }) {
  return (
    <svg className="hummingbird" viewBox="8 0 260 260" width={size} height={size} aria-hidden="true">
      <path className="beak" d="M192 79C213 75 236 66 254 50C256 48.500 258 51 256.500 53C241 72 219 84 196 91C193 88 191 84 192 79Z" fill="#FFB800"/>
      <path d="M199 85.500C218 80 236 71 250 57" fill="none" stroke="#B37600" strokeWidth="2.400" strokeLinecap="round"/>
      <path className="body" d="M194 84C191 66 177 57 162 59C144 61 134 75 131 95C127 122 108 146 82 170C60 190 42 210 30 236C28 241 33 244 37 241C54 228 74 219 95 215C86 224 80 234 77 245C76 250 81 252 84 248C95 232 112 215 131 203C158 185 184 160 188 128C189 115 191 105 196 96Z" fill="#2A4BFF"/>
      <path d="M195.5 94C178 99 160 110 154 130C152 158 132 184 102 208C114 208 124 205 131 201C158 183 184 160 188 128C189 115 191 105 195.5 94Z" fill="#B9C6FF"/>
      <circle cx="171" cy="79" r="8.500" fill="#0B0C0E"/>
      <circle cx="173.6" cy="76.2" r="2.700" fill="#FFFFFF"/>
      <g className="wing">
      <g className="f f4">
      <path d="M140.0 124.0C131.9 143.5 101.3 162.7 70.5 154.8Q64.1 151.7 68.5 148.0C80.9 148.6 107.2 127.4 140.0 124.0Z" fill="#1B34C9"/>
      <path d="M96.3 155.6A54 54 0 0 1 88.7 141.2" fill="none" stroke="#0E1F8A" strokeWidth="2.2"/>
      </g>
      <g className="f f3">
      <path d="M140.0 124.0C121.7 142.5 75.8 153.3 40.4 133.1Q35.2 128.2 40.5 126.0C56.6 131.2 98.0 116.8 140.0 124.0Z" fill="#5C78FF"/>
      <path d="M89.7 143.8A54 54 0 0 1 85.9 123.6M74.9 143.6A68 68 0 0 1 72.1 125.3" fill="none" stroke="#2A4BFF" strokeWidth="2.2"/>
      </g>
      <g className="f f2">
      <path d="M140.0 124.0C112.2 137.0 55.1 131.7 21.1 96.1Q17.8 89.9 23.5 89.4C40.8 101.2 93.9 101.1 140.0 124.0Z" fill="#FF4A32"/>
      <path d="M86.2 128.8A54 54 0 0 1 88.8 106.4M72.0 125.7A68 68 0 0 1 75.1 103.4M58.2 121.0A82 82 0 0 1 61.4 100.6" fill="none" stroke="#B81F0C" strokeWidth="2.2"/>
      </g>
      <g className="f f1">
      <path d="M140.0 124.0C105.8 127.9 46.5 102.2 22.1 52.0Q20.8 45.0 26.4 46.4C41.4 65.0 98.4 83.6 140.0 124.0Z" fill="#FF8A1F"/>
      <path d="M87.1 113.2A54 54 0 0 1 97.2 91.2M74.4 106.6A68 68 0 0 1 85.0 83.8M62.1 98.5A82 82 0 0 1 72.9 76.9M50.7 89.4A96 96 0 0 1 60.6 70.0" fill="none" stroke="#C25A00" strokeWidth="2.2"/>
      </g>
      <g className="f f0">
      <path d="M140.0 124.0C105.5 116.3 55.1 71.4 46.3 14.4Q47.3 7.4 52.1 10.4C61.1 33.9 111.2 71.0 140.0 124.0Z" fill="#FFC21A"/>
      <path d="M93.2 97.2A54 54 0 0 1 109.2 79.5M83.0 87.1A68 68 0 0 1 100.0 68.8M73.6 76.0A82 82 0 0 1 90.7 58.4M65.2 63.9A96 96 0 0 1 81.3 48.2" fill="none" stroke="#C98A00" strokeWidth="2.2"/>
      </g>
      </g>
    </svg>
  );
}

export default Hummingbird;
