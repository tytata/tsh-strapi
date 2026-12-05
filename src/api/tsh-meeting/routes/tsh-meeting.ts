/**
 * tsh-meeting router
 */

import { factories } from '@strapi/strapi';

export default factories.createCoreRouter("api::tsh-meeting.tsh-meeting", {
  config: {
    find: {
      auth: false,
    },
  },
});
