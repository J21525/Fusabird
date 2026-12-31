import { useSettings } from './useSettings.js';
import { getSectionPlace } from '../config/sectionPlaces.js';

// Where the user wants the sections of a page: 'top' | 'bottom' | 'left' | 'right'
export const useSectionPlace = (pageId) => getSectionPlace(useSettings().settings, pageId);
