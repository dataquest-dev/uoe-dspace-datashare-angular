import { inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import {
  combineLatest as observableCombineLatest,
  Observable,
  of as observableOf,
} from 'rxjs';
import {
  defaultIfEmpty,
  map,
  switchMap,
  take,
} from 'rxjs/operators';

import { AuthService } from '../core/auth/auth.service';
import { BitstreamDataService } from '../core/data/bitstream-data.service';
import { AuthorizationDataService } from '../core/data/feature-authorization/authorization-data.service';
import { FeatureID } from '../core/data/feature-authorization/feature-id';
import { RemoteData } from '../core/data/remote-data';
import {
  NativeWindowRef,
  NativeWindowService,
} from '../core/services/window.service';
import { Bitstream } from '../core/shared/bitstream.model';
import { FileService } from '../core/shared/file.service';
import { getFirstCompletedRemoteData } from '../core/shared/operators';
import { hasValue } from '../shared/empty.util';
import { BITSTREAM_PAGE_LINKS_TO_FOLLOW } from './bitstream-page.resolver';

/**
 * Sends a user who clicked a download link straight to the file, without opening the download page first.
 *
 * The download page still handles every other case: the first page load (server-side redirect and signposting
 * headers), missing files, and users who have to log in or have no download rights.
 */
export const bitstreamDownloadRedirectGuard: CanActivateFn = (
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
  router: Router = inject(Router),
  bitstreamDataService: BitstreamDataService = inject(BitstreamDataService),
  authorizationService: AuthorizationDataService = inject(AuthorizationDataService),
  authService: AuthService = inject(AuthService),
  fileService: FileService = inject(FileService),
  windowRef: NativeWindowRef = inject(NativeWindowService) as NativeWindowRef,
): Observable<boolean> => {
  if (!router.navigated) {
    return observableOf(true);
  }

  return bitstreamDataService.findById(route.params.id, true, false, ...BITSTREAM_PAGE_LINKS_TO_FOLLOW).pipe(
    getFirstCompletedRemoteData(),
    switchMap((bitstreamRD: RemoteData<Bitstream>) => hasValue(bitstreamRD.payload)
      ? getDownloadLink(bitstreamRD.payload, authorizationService, authService, fileService)
      : observableOf(null)),
    defaultIfEmpty(null),
    map((downloadLink: string | null) => {
      if (!hasValue(downloadLink)) {
        return true;
      }
      // assign() and not replace(), so that Back returns to the current page when the browser shows the file inline
      windowRef.nativeWindow.location.assign(downloadLink);
      return false;
    }),
  );
};

/**
 * Get the link to the content of a bitstream, or null if the current user may not download it
 */
function getDownloadLink(
  bitstream: Bitstream,
  authorizationService: AuthorizationDataService,
  authService: AuthService,
  fileService: FileService,
): Observable<string | null> {
  const contentLink = bitstream._links.content.href;

  return observableCombineLatest([
    authorizationService.isAuthorized(FeatureID.CanDownload, bitstream.self),
    authService.isAuthenticated(),
  ]).pipe(
    take(1),
    switchMap(([isAuthorized, isLoggedIn]: [boolean, boolean]) => {
      if (!isAuthorized) {
        return observableOf(null);
      }
      return isLoggedIn ? fileService.retrieveFileDownloadLink(contentLink) : observableOf(contentLink);
    }),
    take(1),
  );
}
