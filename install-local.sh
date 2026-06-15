#!/usr/bin/env bash

# ==============================================================================
# CONTROL ELECTORAL LM - SCRIPT DE INSTALACIÓN Y CONFIGURACIÓN LOCAL
# ==============================================================================
# Este script automatiza la instalación, verificación de dependencias,
# construcción del paquete optimizado y levantamiento del servidor local 
# con soporte completo Offline y PWA.
# ==============================================================================

# Colores para salida en terminal
VERDE='\033[0;32m'
INDIGO='\033[38;5;63m'
AMARILLO='\033[1;33m'
ROJO='\033[0;31m'
NC='\033[0m' # Sin color

echo -e "${INDIGO}======================================================${NC}"
echo -e "${INDIGO}          🚀 CONTROL ELECTORAL LM - INSTALADOR 🚀     ${NC}"
echo -e "${INDIGO}======================================================${NC}"
echo -e "Este script configurará su entorno local para ejecutar la aplicación electoral"
echo -e "tanto en modo online conectado como en su robusto modo offline de contingencia."
echo ""

# 1. Verificar versión de Node.js
echo -e "${AMARILLO}[1/5] Verificando dependencias del sistema...${NC}"
if ! command -v node &> /dev/null; then
    echo -e "${ROJO}❌ Node.js no está instalado.${NC}"
    echo -e "Por favor, descargue e instale Node.js (v18 o superior) desde https://nodejs.org/"
    exit 1
else
    NODE_VER=$(node -v)
    echo -e "  ✅ Node.js detectado: ${VERDE}${NODE_VER}${NC}"
fi

if ! command -v npm &> /dev/null; then
    echo -e "${ROJO}❌ npm no está instalado.${NC}"
    echo -e "npm suele venir empacado con Node.js. Verifique su instalación."
    exit 1
else
    NPM_VER=$(npm -v)
    echo -e "  ✅ npm detectado: ${VERDE}v${NPM_VER}${NC}"
fi

# 2. Instalar dependencias npm
echo -e "\n${AMARILLO}[2/5] Instalando dependencias de Node.js...${NC}"
echo -e "Esto podría tomar algunos segundos dependiendo de su velocidad de internet..."
npm install
if [ $? -eq 0 ]; then
    echo -e "  ✅ ¡Dependencias instaladas exitosamente! ${VERDE}[OK]${NC}"
else
    echo -e "  ❌ ${ROJO}Error al ejecutar 'npm install'. Verifique sus permisos de red.${NC}"
    exit 1
fi

# 3. Preparar Variables de Entorno de Configuración
echo -e "\n${AMARILLO}[3/5] Configurando archivo de variables de entorno (.env)...${NC}"
if [ ! -f .env ]; then
    if [ -f .env.example ]; then
        cp .env.example .env
        echo -e "  ✅ Archivo ${VERDE}.env creado${NC} a partir de .env.example."
        echo -e "  ⚠️ Modifique el archivo .env si desea configurar claves de API personalizadas."
    else
        echo "GEMINI_API_KEY=\"\"" > .env
        echo "APP_URL=\"http://localhost:3000\"" >> .env
        echo -e "  ✅ Archivo ${VERDE}.env básico creado${NC}."
    fi
else
    echo -e "  ✅ Archivo ${VERDE}.env activo detectado${NC} (no se sobreescribió)."
fi

# 4. Proceso de Construcción (Build)
echo -e "\n${AMARILLO}[4/5] Compilando la aplicación para producción...${NC}"
npm run build
if [ $? -eq 0 ]; then
    echo -e "  ✅ ¡Compilación exitosa! Los archivos optimizados están en /dist ${VERDE}[OK]${NC}"
else
    echo -e "  ❌ ${ROJO}Falló la compilación de producción. Revise los errores arriba.${NC}"
    exit 1
fi

# 5. Listo para ejecutar
echo -e "\n${AMARILLO}[5/5] Finalizando preparación...${NC}"
echo -e "${VERDE}======================================================${NC}"
echo -e "      🎉 INSTALACIÓN COMPLETADA CON ÉXITO 🎉"
echo -e "${VERDE}======================================================${NC}"
echo -e "La aplicación ya cuenta con:"
echo -e " 🔋 ${INDIGO}Modo de Sincronización Offline Integrado (IndexedDB)${NC}"
echo -e " 📲 ${INDIGO}Service Worker & Manifiesto para instalar como PWA${NC}"
echo -e " 🔒 ${INDIGO}Soporte seguro para integración con Google Sheets y Drive${NC}"
echo ""
echo -e "Para iniciar el sistema de forma local ejecute el comando:"
echo -e "     ${AMARILLO}npm run dev${NC}    (Modo desarrollo)"
echo -e "     o"
echo -e "     ${AMARILLO}npm run start${NC}  (Modo producción)"
echo ""
echo -e "La aplicación estará disponible de inmediato en http://localhost:3000"
echo -e "${VERDE}======================================================${NC}"
