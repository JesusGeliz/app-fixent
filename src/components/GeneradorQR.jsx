import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { db } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';

export default function GeneradorQR() {
  const [sede, setSede] = useState('');
  const [piso, setPiso] = useState('');
  const [zona, setZona] = useState('');
  const [equipo, setEquipo] = useState(''); // NUEVO: Campo Equipo
  
  const [qrActual, setQrActual] = useState(null);
  const [mensaje, setMensaje] = useState('');

  const handleGenerarQR = async (e) => {
    e.preventDefault();
    setMensaje('Aprovisionando en la base de datos...');

    const idQR = uuidv4().slice(0, 13);
    const urlCaptura = `${window.location.origin}/reportar/${idQR}`;

    try {
      // Guardamos en Firebase con la nueva estructura
      await setDoc(doc(db, 'Ubicaciones_QR', idQR), {
        ID_QR: idQR,
        Sede: sede,
        Piso: piso,
        Zona: zona,
        Equipo: equipo, // NUEVO: Se guarda en BD
        Estado_Configuracion: true
      });

      setQrActual({ id: idQR, url: urlCaptura, Sede: sede, Piso: piso, Zona: zona, Equipo: equipo });
      setMensaje('¡QR registrado y listo para impresión!');
      setSede(''); setPiso(''); setZona(''); setEquipo('');
    } catch (error) {
      setMensaje('Error de sistema: ' + error.message);
    }
  };

  const handleImprimir = () => {
    const tituloOriginal = document.title;
    const nombreLogico = `QR_Fixent_${qrActual.Sede}_${qrActual.Piso}_${qrActual.Zona}_${qrActual.Equipo}`.replace(/\s+/g, '_');
    document.title = nombreLogico;
    window.print();
    document.title = tituloOriginal;
  };

  const handleNuevoCodigo = () => {
    setQrActual(null);
    setMensaje('');
  };

  return (
    <section style={{ backgroundColor: '#1e293b', padding: '1.5rem', borderRadius: '8px', color: '#e2e8f0', position: 'relative' }}>
      
      <style>
        {`
          @media print {
            @page {
              size: auto;
              margin: 0mm;
            }
            body {
              margin: 0;
              padding: 0;
            }
            body * { 
              visibility: hidden; 
            }
            #zona-impresion { 
              position: fixed !important; 
              top: 0 !important; 
              left: 0 !important; 
              width: 100vw !important; 
              height: 100vh !important; 
              visibility: visible;
              display: flex !important; 
              flex-direction: column !important;
              align-items: center !important; 
              justify-content: center !important; 
              text-align: center !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            #zona-impresion * {
              visibility: visible;
            }
            #zona-impresion svg {
              width: 350px !important;
              height: 350px !important;
              margin: 15px 0 !important;
            }
            #zona-impresion h4 {
              font-size: 35px !important;
              margin: 0 !important;
            }
            #zona-impresion p {
              font-size: 25px !important;
              margin: 10px 0 0 0 !important;
              font-weight: bold !important;
            }
            #zona-impresion p.equipo-texto {
              font-size: 20px !important;
              font-weight: normal !important;
              margin: 5px 0 0 0 !important;
              color: #1f2937 !important;
            }
            #zona-impresion p:last-child {
              font-size: 14px !important;
              font-weight: normal !important;
              color: #333 !important;
              margin-top: 10px !important;
            }
          }
        `}
      </style>

      <h3>3. Aprovisionamiento de QRs (Impresión Web)</h3>
      <p style={{ fontSize: '0.9rem', color: '#94a3b8' }}>Registre la ubicación y genere la etiqueta para instalación física.</p>
      
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', marginTop: '1rem' }}>
        
        <form onSubmit={handleGenerarQR} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <input type="text" placeholder="Sede (Ej. Principal)" value={sede} onChange={(e) => setSede(e.target.value)} required style={{ padding: '0.5rem', backgroundColor: '#334155', color: 'white', border: '1px solid #475569' }} />
          <input type="text" placeholder="Piso (Ej. Piso 1)" value={piso} onChange={(e) => setPiso(e.target.value)} required style={{ padding: '0.5rem', backgroundColor: '#334155', color: 'white', border: '1px solid #475569' }} />
          <input type="text" placeholder="Zona (Ej. Cuarto de Máquinas)" value={zona} onChange={(e) => setZona(e.target.value)} required style={{ padding: '0.5rem', backgroundColor: '#334155', color: 'white', border: '1px solid #475569' }} />
          {/* NUEVO: Input para el Equipo */}
          <input type="text" placeholder="Equipo / Activo (Ej. Bomba de Agua 1)" value={equipo} onChange={(e) => setEquipo(e.target.value)} required style={{ padding: '0.5rem', backgroundColor: '#334155', color: 'white', border: '1px solid #475569' }} />
          
          <button type="submit" style={{ backgroundColor: '#0284c7', color: 'white', padding: '0.75rem', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>Guardar y Generar</button>
          {mensaje && <p style={{ color: '#4ade80', fontSize: '0.9rem' }}>{mensaje}</p>}
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a', padding: '1.5rem', borderRadius: '8px' }}>
          {qrActual ? (
            <>
              <div id="zona-impresion" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', backgroundColor: 'white', padding: '2rem', borderRadius: '8px', color: 'black' }}>
                <h4 style={{ margin: '0 0 15px 0', fontSize: '1.2rem', textAlign: 'center' }}>Fixent - {qrActual.Sede}</h4>
                <QRCodeSVG value={qrActual.url} size={200} />
                <p style={{ margin: '15px 0 0 0', fontSize: '1rem', fontWeight: 'bold', textAlign: 'center' }}>{qrActual.Piso}<br/>{qrActual.Zona}</p>
                {/* NUEVO: Mostramos el Equipo en la etiqueta */}
                <p className="equipo-texto" style={{ margin: '5px 0 0 0', fontSize: '0.9rem', textAlign: 'center' }}>{qrActual.Equipo}</p>
                <p style={{ margin: '8px 0 0 0', fontSize: '0.7rem', color: 'gray' }}>ID: {qrActual.id}</p>
              </div>
              
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
                <button onClick={handleImprimir} style={{ backgroundColor: '#475569', color: 'white', padding: '0.5rem 1rem', border: 'none', cursor: 'pointer', borderRadius: '4px' }}>🖨️ Imprimir</button>
                <button onClick={handleNuevoCodigo} style={{ backgroundColor: '#166534', color: 'white', padding: '0.5rem 1rem', border: 'none', cursor: 'pointer', borderRadius: '4px' }}>➕ Nuevo QR</button>
              </div>
            </>
          ) : (
            <p style={{ color: '#64748b' }}>Complete el formulario para generar la etiqueta.</p>
          )}
        </div>
      </div>
    </section>
  );
}