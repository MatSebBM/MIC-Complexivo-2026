export interface BlockSector {
  id: string;
  codigo: string;
  nombre: string;
  tipo: 'MANZANA' | 'TORRE';
  descripcion?: string | null;
  estado: boolean;
}

export interface HousingUnit {
  id: string;
  block_id: string;
  numero_unidad: string;
  codigo_catastral: string;
  tipo_lote: 'TERRENO_VACIO' | 'CASA_CONSTRUIDA' | 'EN_CONSTRUCCION' | 'DEPARTAMENTO' | 'COMERCIAL';
  area_m2: number;
  alicuota_coeficiente: number;
  parqueaderos: number;
  bodegas: number;
  owner_id?: string | null;
  estado: boolean;
  block?: BlockSector;
}

export interface Occupancy {
  id: string;
  unit_id: string;
  estado_vivienda: 'PROPIETARIO' | 'ARRENDATARIO' | 'DESOCUPADO' | 'EN_CONSTRUCCION';
  inquilino_nombre?: string | null;
  inquilino_identificacion?: string | null;
  inquilino_telefono?: string | null;
  inquilino_email?: string | null;
  contrato_inicio?: string | null;
  contrato_fin?: string | null;
  monto_garantia?: number | null;
  monto_alquiler?: number | null;
  observaciones?: string | null;
  vigente: boolean;
}

export interface Vehicle {
  id: string;
  unit_id: string;
  placa: string;
  marca: string;
  modelo: string;
  color: string;
  tag_garita?: string | null;
  es_residente_principal: boolean;
  activo: boolean;
}

