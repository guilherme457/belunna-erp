'use client';

import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeSvgProps {
  value: string;
  width?: number;
  height?: number;
  fontSize?: number;
  displayValue?: boolean;
}

export default function BarcodeSvg({
  value,
  width = 1.2,
  height = 24,
  fontSize = 9,
  displayValue = true,
}: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current) return;
    const cleanValue = (value || 'BELUNNA').trim() || 'BELUNNA';

    try {
      JsBarcode(svgRef.current, cleanValue, {
        format: 'CODE128',
        width,
        height,
        fontSize,
        displayValue,
        margin: 0,
      });
    } catch {
      try {
        JsBarcode(svgRef.current, 'BELUNNA', {
          format: 'CODE128',
          width,
          height,
          fontSize,
          displayValue,
          margin: 0,
        });
      } catch {
        // Ignora caso o SVG não esteja montado
      }
    }
  }, [value, width, height, fontSize, displayValue]);

  return <svg ref={svgRef} className="max-w-full h-auto block" />;
}
