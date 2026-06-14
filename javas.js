// ========== CONFIGURACIÓN DE FIREBASE ==========
const firebaseConfig = {
    apiKey: "AIzaSyAQGGO46DgEFDmGLzYGRUQ32PsG-SwqX2o",
    authDomain: "finlearn-910d3.firebaseapp.com",
    databaseURL: "https://finlearn-910d3-default-rtdb.firebaseio.com/",
    projectId: "finlearn-910d3",
    appId: "1:970842448924:web:38d0ebb17eda24652d6bd9"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

// ========== TOAST DE CONEXIÓN (flotante) ==========
        let toastTimeout = null;
        function showToast(message, type = 'error', duration = 4000) {
            const toast = document.getElementById('toastMessage');
            if (!toast) return;
            toast.innerHTML = '';
            toast.style.backgroundColor = type === 'success' ? '#10b981' : '#ef4444';
            toast.appendChild(document.createTextNode(message));
            const closeSpan = document.createElement('span');
            closeSpan.textContent = '✕';
            closeSpan.className = 'toast-close';
            closeSpan.onclick = () => hideToast();
            toast.appendChild(closeSpan);
            toast.classList.add('show');
            if (toastTimeout) clearTimeout(toastTimeout);
            toastTimeout = setTimeout(() => hideToast(), duration);
        }
        function hideToast() {
            const toast = document.getElementById('toastMessage');
            if (toast) toast.classList.remove('show');
        }
        window.addEventListener('online', () => showToast('✅ Conexión restablecida', 'success', 3000));
        window.addEventListener('offline', () => showToast('📡 Sin conexión a internet', 'error', 4000));
        if (!navigator.onLine) setTimeout(() => showToast('📡 Sin conexión a internet', 'error', 4000), 500);
// ========== VARIABLES GLOBALES ==========
let usuarioActual = null;
let gastos = [];         // array local de gastos (con id, fecha, categoria, monto)
let chartInstance = null;
let gastosRef = null;    // referencia a Firebase

// ========== AUTENTICACIÓN Y SINCRONIZACIÓN ==========
auth.onAuthStateChanged((user) => {
    if (!user) {
        window.location.href = 'index.html';
        return;
    }
    usuarioActual = user;
    iniciarSincronizacionGastos();
});

function iniciarSincronizacionGastos() {
    if (!usuarioActual) return;
    gastosRef = db.ref(`usuarios/${usuarioActual.uid}/gastos`);
    // Escuchar cambios en tiempo real
    gastosRef.on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            gastos = Object.entries(data).map(([id, gasto]) => ({ id, ...gasto }));
            // Ordenar por fecha descendente (más reciente primero)
            gastos.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        } else {
            gastos = [];
        }
        renderizarTabla(gastos);
        renderizarGrafica(gastos);
    }, (error) => {
        console.error(error);
        showToast("Error al cargar datos. Revisa tu conexión.", "error", 4000);
    });
}

// ========== OPERACIONES CRUD ==========
async function agregarGasto(fecha, categoria, monto) {
    if (!usuarioActual) return;
    const nuevoGasto = {
        fecha,
        categoria: categoria.trim(),
        monto: parseFloat(monto),
        timestamp: Date.now()
    };
    try {
        await gastosRef.push(nuevoGasto);
        showToast("Gasto agregado correctamente", "success", 2000);
    } catch (error) {
        console.error(error);
        showToast("Error al guardar. Sin conexión?", "error", 3000);
    }
}

async function eliminarGasto(id) {
    if (!usuarioActual || !confirm('¿Eliminar este gasto?')) return;
    try {
        await gastosRef.child(id).remove();
        showToast("Gasto eliminado", "success", 2000);
    } catch (error) {
        console.error(error);
        showToast("Error al eliminar", "error", 3000);
    }
}

// ========== RENDERIZADO ==========
function renderizarTabla(gastosArray) {
    const tbody = document.getElementById('cuerpoTabla');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (!gastosArray.length) {
        tbody.innerHTML = '<tr><td colspan="3">No hay gastos registrados</td></tr>';
        return;
    }
    gastosArray.forEach(gasto => {
        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td>${gasto.fecha}</td>
            <td>${escapeHtml(gasto.categoria)}</td>
            <td>$${gasto.monto.toFixed(2)}</td>
            <td><button class="btn-eliminar" data-id="${gasto.id}">Eliminar</button></td>
        `;
        tbody.appendChild(fila);
    });
    // Asignar eventos a los botones Eliminar
    document.querySelectorAll('.btn-eliminar').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = btn.getAttribute('data-id');
            eliminarGasto(id);
        });
    });
}

function renderizarGrafica(gastosArray) {
    const canvas = document.getElementById('miGrafica');
    if (!canvas) return;
    if (!gastosArray.length) {
        if (chartInstance) chartInstance.destroy();
        const ctx = canvas.getContext('2d');
        chartInstance = new Chart(ctx, {
            type: 'bar',
            data: { labels: [], datasets: [] }
        });
        return;
    }
    // Agrupar por categoría
    const categorias = {};
    gastosArray.forEach(g => {
        categorias[g.categoria] = (categorias[g.categoria] || 0) + g.monto;
    });
    const labels = Object.keys(categorias);
    const datos = Object.values(categorias);
    const ctx = canvas.getContext('2d');
    if (chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Gastos por categoría ($)',
                data: datos,
                backgroundColor: 'rgba(139, 92, 246, 0.7)',
                borderColor: '#8b5cf6',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { callback: value => '$' + value }
                }
            }
        }
    });
}

// ========== FILTROS (sobre el array local gastos) ==========
function filtrarPorFecha(inicio, fin) {
    const filtrados = gastos.filter(g => g.fecha >= inicio && g.fecha <= fin);
    renderizarTabla(filtrados);
    renderizarGrafica(filtrados);
}
function hoyString() { return new Date().toISOString().split('T')[0]; }
function primerDiaMesString() {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-01`;
}
function ultimoDiaMesString() {
    const hoy = new Date();
    const ultimo = new Date(hoy.getFullYear(), hoy.getMonth()+1, 0);
    return ultimo.toISOString().split('T')[0];
}
function primerDiaAnioString() { return `${new Date().getFullYear()}-01-01`; }
function ultimoDiaAnioString() { return `${new Date().getFullYear()}-12-31`; }

async function filtrarHoy() { filtrarPorFecha(hoyString(), hoyString()); }
async function filtrarMes() { filtrarPorFecha(primerDiaMesString(), ultimoDiaMesString()); }
async function filtrarAnio() { filtrarPorFecha(primerDiaAnioString(), ultimoDiaAnioString()); }
async function filtrarTodos() {
    renderizarTabla(gastos);
    renderizarGrafica(gastos);
}

// Asignar eventos a los botones de filtro
const btnHoy = document.getElementById('filtroHoy');
const btnMes = document.getElementById('filtroMes');
const btnAnio = document.getElementById('filtroAnio');
const btnTodos = document.getElementById('filtroTodos');
if (btnHoy) btnHoy.addEventListener('click', filtrarHoy);
if (btnMes) btnMes.addEventListener('click', filtrarMes);
if (btnAnio) btnAnio.addEventListener('click', filtrarAnio);
if (btnTodos) btnTodos.addEventListener('click', filtrarTodos);

// ========== FORMULARIO DE GASTO ==========
const formGasto = document.getElementById('formGasto');
if (formGasto) {
    formGasto.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fecha = document.getElementById('fecha').value;
        const categoria = document.getElementById('categoria').value.trim();
        const monto = parseFloat(document.getElementById('monto').value);
        if (!fecha || !categoria || isNaN(monto) || monto <= 0) {
            alert('Completa todos los campos correctamente.');
            return;
        }
        await agregarGasto(fecha, categoria, monto);
        formGasto.reset();
        // Si la fecha no se llena automáticamente, la dejamos vacía
        if (document.getElementById('fecha')) document.getElementById('fecha').value = hoyString();
    });
}

// ========== CONSEJOS CON IA (Gemini) ==========
const API_KEY_GEMINI = "AIzaSyBzQQrjzXJV6-OMNYYRR7ABc8BZ0ydboZY";
const API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";

async function obtenerConsejoIA() {
    const btn = document.getElementById('btnConsejoIA');
    const contenedor = document.getElementById('contenedorConsejos');
    if (!contenedor) return;
    if (!gastos.length) {
        contenedor.innerHTML = `<div class="tarjeta-consejo">📝 Aún no has registrado gastos. ¡Agrega algunos para recibir consejos personalizados!</div>`;
        return;
    }
    btn.textContent = "⏳ Generando consejo...";
    btn.disabled = true;
    contenedor.innerHTML = '<div class="tarjeta-consejo">🤔 Analizando tus gastos...</div>';
    try {
        const totalGastos = gastos.reduce((sum, g) => sum + g.monto, 0);
        const categorias = {};
        gastos.forEach(g => {
            categorias[g.categoria] = (categorias[g.categoria] || 0) + g.monto;
        });
        let categoriaMayor = "", montoMayor = 0;
        for (const [cat, monto] of Object.entries(categorias)) {
            if (monto > montoMayor) {
                montoMayor = monto;
                categoriaMayor = cat;
            }
        }
        const prompt = `Eres un asesor financiero amigable y práctico. Basado en estos datos de gastos:
- Total gastado: $${totalGastos.toFixed(2)}
- Categoría con mayor gasto: ${categoriaMayor} ($${montoMayor.toFixed(2)})
- Desglose por categoría: ${JSON.stringify(categorias)}
Da UN consejo concreto y personalizado para ahorrar dinero. El consejo debe ser específico, accionable y máximo 3 oraciones. Responde SOLO con el consejo, sin introducciones ni despedidas.`;

        const respuesta = await fetch(`${API_URL}?key=${API_KEY_GEMINI}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }]
            })
        });
        if (!respuesta.ok) {
            const errorText = await respuesta.text();
            throw new Error(`HTTP ${respuesta.status}: ${errorText}`);
        }
        const data = await respuesta.json();
        const consejo = data.candidates[0].content.parts[0].text;
        contenedor.innerHTML = `<div class="tarjeta-consejo"><strong>💡 Tu consejo personalizado:</strong><br><br>${consejo}<br><br><small>✨ Basado en ${gastos.length} gastos registrados</small></div>`;
    } catch (error) {
        console.error('Error al obtener consejo:', error);
        contenedor.innerHTML = `<div class="tarjeta-consejo error">⚠️ Error al generar consejo. Intenta más tarde.</div>`;
    } finally {
        btn.textContent = "Obtener consejo con IA";
        btn.disabled = false;
    }
}
const btnConsejo = document.getElementById('btnConsejoIA');
if (btnConsejo) btnConsejo.addEventListener('click', obtenerConsejoIA);

// ========== UTILIDADES ==========
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>]/g, m => m === '&' ? '&amp;' : (m === '<' ? '&lt;' : '&gt;'));
}

// Establecer la fecha actual en el campo de fecha (si existe) para facilitar el ingreso
const fechaInput = document.getElementById('fecha');
if (fechaInput) fechaInput.value = hoyString();
