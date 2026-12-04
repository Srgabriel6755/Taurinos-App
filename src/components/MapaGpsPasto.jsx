import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Geolocation } from '@capacitor/geolocation';
import * as turf from '@turf/turf';
import {
  FORRAGEIRAS_MANEJO,
  calcularLotacaoUA,
  calcularResumoEspacialPropriedade,
  calcularDimensionamentoPiquetes,
  ratearDiasPiquetesDesiguais,
} from '../modules/taurinosCore';

const CORES_PIQUETE = ['#2f9e6b', '#3b82c4', '#d6a21e', '#8b5cc4', '#d64545', '#4f9d9d'];

const RELEVO_OPCOES = {