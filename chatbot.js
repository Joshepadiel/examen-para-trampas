// chatbot.js - Versión extendida con vigilancia avanzada

class ExamenChatbot {
    constructor(alumnoId) {
        this.alumnoId = alumnoId;
        this.messagesContainer = document.getElementById("chatbotMessages");
        this.messageQueue = [];
        this.processingQueue = false;
        this.contadorSospechas = 0;
        this.tecladoAbierto = false;
        this.aperturasDelTeclado = 0;
        this.originalHeight = window.innerHeight;
        this.inactividadTimer = null;

        this.init();
    }

    init() {
        this.getChatbotMessage('bienvenida');
        this.setupEventListeners();
        this.checkNetwork();
        this.monitorKeyboard();
        setInterval(() => this.processMessageQueue(), 2000);
        setInterval(() => this.checkNetwork(), 10000); // cada 10s
    }

    setupEventListeners() {
        // Cambios de pestaña
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                this.registrarEvento('salida');
                this.getChatbotMessage('salida');
                this.alertaSospechosa('Salida de la pestaña');
            } else {
                this.registrarEvento('regreso');
                this.getChatbotMessage('regreso');
            }
        });

        // Copiar / Pegar / Menú contextual
        document.addEventListener("copy", e => {
            if (!e.target.classList.contains('user-input')) {
                e.preventDefault();
                this.addMessage("🚫 Copiar no está permitido.");
                this.alertaSospechosa('Intento de copiar');
            }
        });

        document.addEventListener("paste", e => {
            if (!e.target.classList.contains('user-input')) {
                e.preventDefault();
                this.addMessage("🚫 Pegar no está permitido.");
                this.alertaSospechosa('Intento de pegar');
            }
        });

        document.addEventListener("contextmenu", e => {
            e.preventDefault();
            this.addMessage("ℹ️ Menú contextual deshabilitado.");
            this.alertaSospechosa('Intento de menú contextual');
        });

        // Inactividad
        const resetInactividad = () => {
            clearTimeout(this.inactividadTimer);
            this.inactividadTimer = setTimeout(() => {
                this.addMessage("⏳ ¿Necesitas ayuda? Estás inactivo.");
                this.mostrarAlerta("Llevas un rato sin moverte.", "warning");
                this.alertaSospechosa("Inactividad prolongada");
            }, 60000);
        };
        document.addEventListener("mousemove", resetInactividad);
        document.addEventListener("keypress", resetInactividad);
        resetInactividad();
    }

    alertaSospechosa(mensaje, tipo = 'alerta') {
        this.contadorSospechas++;
        this.actualizarContadorSospechas();
        this.mostrarAlerta(mensaje, tipo);
        this.registrarEvento('sospechoso: ' + mensaje);
    }

    actualizarContadorSospechas() {
        const el1 = document.getElementById('contadorEventos');
        const el2 = document.getElementById('contadorSospechasIcon');
        if (el1) el1.textContent = this.contadorSospechas;
        if (el2) el2.textContent = this.contadorSospechas;
    }

    mostrarAlerta(mensaje, tipo = 'alerta') {
        const elementId = tipo === 'alerta' ? 'alertaBanner' : 'warningBanner';
        const banner = document.getElementById(elementId);
        if (banner) {
            banner.textContent = mensaje;
            banner.style.display = 'block';
            setTimeout(() => {
                banner.style.display = 'none';
            }, 6000);
        }
    }

    async getChatbotMessage(tipo) {
        try {
            const response = await fetch(`/mensajes_chatbot/${tipo}`);
            const data = await response.json();
            this.addMessage(data.mensaje);
        } catch (error) {
            console.error("Error al obtener mensaje del chatbot:", error);
        }
    }

    async registrarEvento(tipo) {
        try {
            await fetch('/registrar_evento', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ alumno: this.alumnoId, tipo })
            });
        } catch (error) {
            console.error("Error al registrar evento:", error);
        }
    }

    addMessage(message) {
        this.messageQueue.push(message);
        this.processMessageQueue();
    }

    processMessageQueue() {
        if (this.processingQueue || this.messageQueue.length === 0) return;
        this.processingQueue = true;

        const message = this.messageQueue.shift();
        const msgElement = document.createElement("div");
        msgElement.className = "chatbot-message";
        msgElement.textContent = message;
        this.messagesContainer.appendChild(msgElement);
        this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;

        setTimeout(() => {
            this.processingQueue = false;
            this.processMessageQueue();
        }, 500);
    }

    tiempoAdvertencia(segundos) {
        if (segundos < 30) {
            this.addMessage("⚠️ Respondiste muy rápido. Revisa tus respuestas.");
        } else if (segundos % 60 === 0) {
            this.getChatbotMessage('tiempo');
        }
    }

    checkNetwork() {
        const online = navigator.onLine;
        const statusLabel = document.getElementById('estadoRed');
        if (statusLabel) {
            statusLabel.textContent = online ? 'Online' : 'Offline';
            statusLabel.style.color = online ? 'green' : 'red';
        }

        if (!online) {
            this.mostrarAlerta("🔌 Se perdió la conexión a internet.", "alerta");
            this.alertaSospechosa("Sin conexión");
        } else {
            this.mostrarAlerta("✅ Conexión restablecida", "warning");
        }
    }

    monitorKeyboard() {
        if (/Mobi|Android/i.test(navigator.userAgent)) {
            window.addEventListener('resize', () => {
                if (window.innerHeight < this.originalHeight * 0.8) {
                    this.aperturasDelTeclado++;
                    if (this.aperturasDelTeclado > 5) {
                        this.alertaSospechosa("Aperturas frecuentes del teclado sin escribir");
                        this.aperturasDelTeclado = 0;
                    }
                }
            });
        }
    }
}

// Función global para inicializar el chatbot
function inicializarChatbot(alumnoId) {
    return new ExamenChatbot(alumnoId);
}
