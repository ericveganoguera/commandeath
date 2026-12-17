/* Configuración de Commandeath.
   Deja supabaseUrl vacío para usar la app solo en modo invitado (todo en el móvil).
   Para activar cuentas, sigue supabase/README.md y pega aquí la URL del proyecto y la clave «anon public».
   Esa clave es pública por diseño: la seguridad la ponen las políticas RLS de supabase/schema.sql. */
window.COMMANDEATH_CONFIG = {
  supabaseUrl: '',      // p. ej. 'https://abcdefghijklmnop.supabase.co'
  supabaseAnonKey: '',  // Project Settings → API → anon public
  apple: false,         // ponlo a true cuando configures «Sign in with Apple»
};
